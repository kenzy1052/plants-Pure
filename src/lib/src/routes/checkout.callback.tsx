import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Check, CheckCircle2, Clock, Copy, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { checkPaymentStatus, retryPayment } from "@/lib/checkout.functions";
import { useCart } from "@/lib/cart-store";
import { formatGHS } from "@/lib/money";
import {
  CHECKOUT_REQUEST_KEY,
  PENDING_PAYMENT_KEY,
  REFERENCE_PATTERN,
  createPaymentPoller,
  describePayment,
  isDefinitive,
  type PollPhase,
  type Poller,
  type PublicPaymentStatus,
  type ViewIcon,
} from "@/lib/payment-state";

const truthy = z.union([z.literal(1), z.literal("1"), z.literal(true), z.literal("true")]);

export const Route = createFileRoute("/checkout/callback")({
  // Hubtel adds `checkoutid` to the return link; we ignore it. `cancelled=1` is added by OUR cancellation link.
  validateSearch: (s) => z.object({ reference: z.string().max(64).optional().catch(undefined), cancelled: truthy.optional().catch(undefined) }).parse(s),
  head: () => ({
    meta: [
      { title: "Payment status | Plants & Pure" },
      { name: "description", content: "Check the status of your Plants & Pure payment." },
      { property: "og:title", content: "Payment status — Plants & Pure" },
      { property: "og:description", content: "Your Plants & Pure order status." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Callback,
});

const ICONS: Record<ViewIcon, React.ReactNode> = {
  spinner: <Loader2 className="h-8 w-8 animate-spin" />,
  check: <CheckCircle2 className="h-8 w-8" />,
  clock: <Clock className="h-8 w-8" />,
  cross: <XCircle className="h-8 w-8" />,
};
const TONES = { neutral: "bg-container", success: "bg-sage text-forest", warning: "bg-warning-soft text-warning", danger: "bg-destructive/10 text-destructive" } as const;

class FatalStatusError extends Error {}

function forget(key: string, where: "local" | "session") {
  try {
    (where === "local" ? window.localStorage : window.sessionStorage).removeItem(key);
  } catch {
    /* ignore */
  }
}

/**
 * The redirect only says WHICH payment to look at. The server asks Hubtel before anything is shown as paid,
 * cancelled, failed or expired. The page never refreshes forever: polling is bounded (see createPaymentPoller)
 * and every result that ends the story also ends the spinner.
 */
function Callback() {
  const { reference, cancelled } = Route.useSearch();
  const ref = reference ?? "";
  const check = useServerFn(checkPaymentStatus);
  const retry = useServerFn(retryPayment);
  const clear = useCart((s) => s.clear);
  const [status, setStatus] = useState<PublicPaymentStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [polling, setPolling] = useState<PollPhase>("active");
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const poller = useRef<Poller | null>(null);
  const latest = useRef<PublicPaymentStatus | null>(null);

  useEffect(() => {
    if (!REFERENCE_PATTERN.test(ref)) {
      setError("This payment link is not valid.");
      setPolling("stopped");
      return;
    }
    let mounted = true;
    let first = true;
    let fatal: string | null = null;
    setStatus(null);
    setError(null);
    setPolling("active");

    const p = createPaymentPoller({
      check: async () => {
        // Only the FIRST request says how the customer arrived; the server remembers it.
        const hint = first ? (cancelled ? "cancelled" : "returned") : undefined;
        first = false;
        const res = await check({ data: { reference: ref, hint } });
        if (!res.ok) {
          if (res.code === "not_found") {
            fatal = res.error;
            throw new FatalStatusError(res.error);
          }
          throw new Error(res.error);
        }
        return res.data;
      },
      onStatus: (s) => {
        if (!mounted) return;
        latest.current = s;
        setStatus(s);
        setError(null);
        if (s.state === "paid") {
          clear();
          forget(CHECKOUT_REQUEST_KEY, "session");
        }
        if (isDefinitive(s.state)) forget(PENDING_PAYMENT_KEY, "local");
      },
      onError: () => {
        if (!mounted || !fatal) return;
        setError(fatal);
        p.stop();
      },
      onStop: (reason) => {
        if (!mounted) return;
        setPolling("stopped");
        if (reason === "errors") {
          setError("We're temporarily unable to verify your payment. Please check again shortly. Do not initiate another payment until your previous transaction has been checked.");
        }
      },
    });
    poller.current = p;
    p.start();

    // Coming back to this tab: look again (one fresh, bounded round) unless the payment is already settled.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const s = latest.current;
      if (s && !isDefinitive(s.state) && !p.running && !s.legacy) {
        setPolling("active");
        p.checkNow();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      mounted = false;
      document.removeEventListener("visibilitychange", onVisible);
      p.stop();
    };
  }, [ref]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkAgain = useCallback(() => {
    setError(null);
    setRetryError(null);
    setPolling("active");
    poller.current?.checkNow();
  }, []);

  const tryAgain = async () => {
    setRetrying(true);
    setRetryError(null);
    try {
      const res = await retry({ data: { reference: ref } });
      if (res.ok) {
        try {
          window.localStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify({ reference: res.data.reference, at: Date.now() }));
        } catch {
          /* ignore */
        }
        window.location.assign(res.data.checkoutUrl);
        return;
      }
      setRetryError(res.error);
    } catch {
      setRetryError("We couldn't reach the server. Please check your connection and try again.");
    }
    setRetrying(false);
  };

  const view = describePayment({ status, error, polling });

  return (
    <div className="container-page flex min-h-[80vh] items-center justify-center pb-20 pt-32">
      <div className="w-full max-w-lg rounded-[2rem] bg-surface p-8 text-center shadow-soft sm:p-12">
        <div className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${TONES[view.tone]}`}>{ICONS[view.icon]}</div>
        <div role="status" aria-live="polite">
          <h1 className="type-section mt-6">{view.title}</h1>
          <p className="type-body mt-3 text-muted-foreground">{view.body}</p>
        </div>
        {retryError && <p role="alert" className="type-small mt-4 rounded-2xl bg-destructive/10 p-3 text-destructive">{retryError}</p>}
        {status?.trackingCode && (
          <div className="mt-8 rounded-2xl border-2 border-dashed border-pepper/60 bg-pepper/5 p-5">
            <p className="type-label text-muted-foreground">Your tracking code</p>
            <div className="mt-2 flex items-center justify-center gap-3">
              <span className="font-display text-3xl tracking-wide">{status.trackingCode}</span>
              <button
                type="button"
                aria-label="Copy tracking code"
                onClick={() => {
                  navigator.clipboard?.writeText(status.trackingCode!).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  });
                }}
                className="rounded-full p-2 hover:bg-container"
              >
                {copied ? <Check className="h-4 w-4 text-olive" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
            <p className="type-small mt-2 text-muted-foreground">Keep this code to follow your order. It's also in your receipt email.</p>
          </div>
        )}
        {status && (
          <dl className="type-small mt-8 grid grid-cols-2 gap-3 rounded-2xl bg-container p-5 text-left">
            <dt className="text-muted-foreground">Order</dt>
            <dd className="text-right font-medium">#{status.orderNumber}</dd>
            <dt className="text-muted-foreground">Amount</dt>
            <dd className="text-right font-medium tabular-nums">{formatGHS(status.amount)}</dd>
            <dt className="text-muted-foreground">Reference</dt>
            <dd className="truncate text-right font-mono text-xs">{status.reference}</dd>
          </dl>
        )}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {view.actions.map((a) => {
            switch (a) {
              case "track":
                return status?.trackingCode ? (
                  <Button key={a} asChild variant="pepper">
                    <Link to="/track" search={{ code: status.trackingCode }}>Track my order</Link>
                  </Button>
                ) : null;
              case "shop":
                return (
                  <Button key={a} asChild variant="outline">
                    <Link to="/shop">Continue shopping</Link>
                  </Button>
                );
              case "retry":
                return (
                  <Button key={a} variant="pepper" onClick={tryAgain} disabled={retrying}>
                    {retrying ? "Connecting to Hubtel…" : "Try payment again"}
                  </Button>
                );
              case "check":
                return (
                  <Button key={a} variant="pepper" onClick={checkAgain} disabled={polling === "active"}>
                    Check again
                  </Button>
                );
              case "contact":
                return (
                  <Button key={a} asChild variant="outline">
                    <Link to="/contact">Contact us</Link>
                  </Button>
                );
              case "checkout":
                return (
                  <Button key={a} asChild variant="outline">
                    <Link to="/checkout">Back to checkout</Link>
                  </Button>
                );
            }
          })}
        </div>
      </div>
    </div>
  );
}
