import { realEmail } from "@/lib/account-id";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Clock, Loader2, Lock, MapPin, Minus, Plus, Store, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductImage } from "@/components/shop/ProductCard";
import { deliveryFeeFor, deliveryZonesQuery } from "@/lib/catalogue";
import { cartSubtotal, useCart } from "@/lib/cart-store";
import { initializeCheckout } from "@/lib/checkout.functions";
import { checkoutSchema } from "@/lib/schemas";
import { CHECKOUT_REQUEST_KEY, PENDING_PAYMENT_KEY, REFERENCE_PATTERN } from "@/lib/payment-state";
import { formatGHS } from "@/lib/money";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { getDeliveryQuote } from "@/lib/delivery.functions";
import { DeliveryLocationPicker } from "@/components/checkout/DeliveryLocationPicker";
import { checkDestination, composeDeliveryText, EMPTY_DESTINATION, type DestinationDraft, type DestinationField } from "@/lib/delivery-draft";

export const Route = createFileRoute("/checkout/")({
  head: () => ({
    meta: [
      { title: "Checkout | Plants & Pure" },
      { name: "description", content: "Complete your Plants & Pure order and pay securely in Ghana cedis through Hubtel (Mobile Money or card)." },
      { property: "og:title", content: "Checkout — Plants & Pure" },
      { property: "og:description", content: "Secure checkout in Ghana cedis." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Checkout,
});

type Form = { name: string; phone: string; email: string; address: string; notes: string };

function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="type-label text-muted-foreground">{label}</span>
      <div className="mt-2">{children}</div>
      {error ? <span className="type-small mt-1.5 block text-destructive">{error}</span> : hint ? <span className="type-small mt-1.5 block text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "type-body h-12 w-full rounded-2xl border border-input bg-surface px-4 outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-foreground focus:ring-4 focus:ring-ring/15 aria-[invalid=true]:border-destructive";

/**
 * One order per unchanged checkout. The key is kept in sessionStorage so that coming back from Hubtel (Back
 * button, "Try again") re-uses the SAME order instead of creating a second one. Any change to the cart,
 * delivery option or contact details produces a new key.
 */
function requestIdFor(signature: string): string {
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_REQUEST_KEY);
    const stored = raw ? (JSON.parse(raw) as { sig?: string; id?: string }) : null;
    if (stored?.sig === signature && stored.id) return stored.id;
    const id = crypto.randomUUID();
    window.sessionStorage.setItem(CHECKOUT_REQUEST_KEY, JSON.stringify({ sig: signature, id }));
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

function clearStoredRequest() {
  try {
    window.sessionStorage.removeItem(CHECKOUT_REQUEST_KEY);
  } catch {
    /* ignore */
  }
}

function Checkout() {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const lines = useCart((s) => s.lines);
  const setQuantity = useCart((s) => s.setQuantity);
  const removeLine = useCart((s) => s.remove);
  const { user, loading: authLoading } = useAuth();
  const zones = useQuery(deliveryZonesQuery());
  const [zoneId, setZoneId] = useState<string>("");
  const [form, setForm] = useState<Form>({ name: "", phone: "", email: "", address: "", notes: "" });
  const [dest, setDest] = useState<DestinationDraft>(EMPTY_DESTINATION);
  const [destErrors, setDestErrors] = useState<Partial<Record<DestinationField, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<keyof Form | "zone", string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [inProgress, setInProgress] = useState<string | null>(null);
  const start = useServerFn(initializeCheckout);

  useEffect(() => {
    if (!zoneId && zones.data?.length) setZoneId(zones.data[0]!.id);
  }, [zones.data, zoneId]);

  // Pre-fill from the signed-in customer's profile.
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await getSupabase().rpc("ensure_my_profile");
      const p = (Array.isArray(data) ? data[0] : data) as { first_name?: string; last_name?: string; phone?: string; delivery_address?: string } | null;
      setForm((f) => ({
        ...f,
        email: f.email || realEmail(user.email),
        name: f.name || [p?.first_name, p?.last_name].filter(Boolean).join(" "),
        phone: f.phone || p?.phone || "",
        address: f.address || p?.delivery_address || "",
      }));
      // Seed the delivery address (text only: a pin is never guessed) for customers who saved one.
      setDest((d) => (d.address ? d : { ...d, address: p?.delivery_address ?? "" }));
    })();
  }, [user]);

  // A payment the customer started recently (so they can check what happened before paying again).
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PENDING_PAYMENT_KEY);
      const p = raw ? (JSON.parse(raw) as { reference?: string; at?: number }) : null;
      if (p?.reference && REFERENCE_PATTERN.test(p.reference) && typeof p.at === "number" && Date.now() - p.at < 3 * 3600_000) setInProgress(p.reference);
    } catch {
      /* storage unavailable: no banner */
    }
  }, []);

  // Coming back with the browser's Back button can restore this page frozen in its "connecting" state.
  useEffect(() => {
    const reset = () => setSubmitting(false);
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, []);

  const zone = zones.data?.find((z) => z.id === zoneId);
  const subtotal = cartSubtotal(lines);
  const askQuote = useServerFn(getDeliveryQuote);
  const quote = useQuery({
    queryKey: ["delivery-quote", dest.lat, dest.lng],
    queryFn: () => askQuote({ data: dest.lat != null && dest.lng != null ? { lat: dest.lat, lng: dest.lng } : {} }),
    staleTime: (query) => (query.state.data?.error ? 0 : 4 * 60_000), // BikesDrop quotes last 5 minutes
  });
  const live = !!zone && !zone.is_pickup && !!quote.data?.live;
  const free = zone?.free_over != null && subtotal >= Number(zone.free_over);
  const fee = live ? (free ? 0 : (quote.data?.price ?? 0)) : deliveryFeeFor(zone, subtotal);
  const waiting = !!zone && !zone.is_pickup && (quote.isPending || (live && !free && quote.data?.price == null));
  const total = subtotal + (waiting ? 0 : fee);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (waiting && dest.lat != null) return setServerError(quote.data?.error ?? "Still getting your delivery price. Try again in a moment.");
    const delivering = !!zone && !zone.is_pickup;
    let address = zone?.is_pickup && !form.address.trim() ? `Collection: ${zone.name}` : form.address;
    let notes: string | undefined = form.notes || undefined;
    let destBad: Partial<Record<DestinationField, string>> | null = null;
    if (delivering) {
      const checked = checkDestination(dest);
      if (!checked.ok) destBad = checked.errors;
      else {
        const text = composeDeliveryText(checked.value, form.notes);
        if (!text.ok) destBad = text.errors;
        else ({ address, notes } = text);
      }
      if (destBad) address = "Delivery address pending";
    }
    setDestErrors(destBad ?? {});
    const payload = {
      clientRequestId: requestIdFor(JSON.stringify([lines.map((l) => [l.productId, l.quantity]), zoneId, form.name, form.phone, form.email, address, notes, fee])),
      items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
      zoneId,
      dropoff: delivering && dest.lat != null && dest.lng != null ? { lat: dest.lat, lng: dest.lng } : undefined,
      shownFee: live ? fee : undefined,
      customer: { name: form.name, phone: form.phone, email: form.email, address, notes },
    };
    const parsed = checkoutSchema.safeParse(payload);
    if (!parsed.success) {
      const next: typeof errors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] === "customer" ? (issue.path[1] as keyof Form) : issue.path[0] === "zoneId" ? "zone" : null;
        if (key && !next[key]) next[key] = key === "name" ? "Please enter your full name" : key === "address" ? "Please enter a delivery address" : key === "zone" ? "Please choose a delivery option" : issue.message;
      }
      setErrors(next);
      return;
    }
    if (destBad) {
      setErrors({});
      return;
    }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await start({ data: parsed.data });
      if (res.ok) {
        try {
          window.localStorage.setItem(PENDING_PAYMENT_KEY, JSON.stringify({ reference: res.data.reference, at: Date.now() }));
        } catch {
          /* storage unavailable: the payment page still works from the return link */
        }
        window.location.assign(res.data.checkoutUrl);
        return;
      }
      setServerError(res.error);
      if (res.code === "price_changed") void quote.refetch();
      if (res.code === "duplicate_request" || res.code === "order_not_payable") clearStoredRequest();
    } catch {
      setServerError("We couldn't reach the server. Please check your connection and try again.");
    }
    setSubmitting(false);
  };

  if (!hydrated) return <div className="min-h-[70vh] pt-32" />;

  if (lines.length === 0) {
    return (
      <div className="container-page flex min-h-[70vh] flex-col items-center justify-center pt-28 text-center">
        <h1 className="type-section">Your cart is empty</h1>
        <p className="type-body mt-3 text-muted-foreground">Add a few things from the shop to check out.</p>
        <Button asChild className="mt-6">
          <Link to="/shop">Browse the shop</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="container-page pb-24 pt-28 sm:pt-32">
      <p className="type-label text-muted-foreground">Checkout</p>
      <h1 className="type-page mt-3">Almost yours.</h1>

      {!authLoading && !user && (
        <div role="note" className="mt-6 flex flex-col gap-4 rounded-[1.5rem] border border-border bg-sage p-5 sm:flex-row sm:items-center">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-forest ring-1 ring-border">
            <UserRound className="h-5 w-5" />
          </span>
          <p className="type-small min-w-0 flex-1 text-forest">
            <span className="font-semibold">You're checking out as a guest.</span> Create an account or sign in to see your orders, confirm delivery and fill in your details automatically. You can also carry on without one.
          </p>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button asChild size="sm" variant="pepper">
              <Link to="/auth/sign-up" search={{ next: "/checkout" }}>Create account</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link to="/auth/sign-in" search={{ next: "/checkout" }}>Sign in</Link>
            </Button>
          </div>
        </div>
      )}

      {inProgress && (
        <div role="status" className="mt-6 flex flex-col gap-3 rounded-[1.5rem] border border-border bg-warning-soft p-5 sm:flex-row sm:items-center">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-warning ring-1 ring-border">
            <Clock className="h-5 w-5" />
          </span>
          <p className="type-small min-w-0 flex-1">
            <span className="font-semibold">You started a payment recently.</span> If you're not sure whether it went through, check it first so you don't pay twice.
          </p>
          <Button asChild size="sm" variant="outline">
            <Link to="/checkout/callback" search={{ reference: inProgress }}>Check my payment</Link>
          </Button>
        </div>
      )}

      <form onSubmit={submit} noValidate className="mt-12 grid gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="space-y-10 lg:col-span-7">
          <section className="rounded-[2rem] bg-surface p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <h2 className="type-sub">Your details</h2>
              {!user && (
                <Link to="/auth/sign-in" search={{ next: "/checkout" }} className="type-small link-line text-muted-foreground">
                  Have an account? Sign in
                </Link>
              )}
            </div>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Full name" error={errors.name}>
                  <input className={inputClass} value={form.name} onChange={set("name")} autoComplete="name" aria-invalid={!!errors.name} />
                </Field>
              </div>
              <Field label="Phone" error={errors.phone}>
                <input className={inputClass} value={form.phone} onChange={set("phone")} type="tel" autoComplete="tel" placeholder="024 000 0000" aria-invalid={!!errors.phone} />
              </Field>
              <Field label="Email" error={errors.email} hint="Your receipt is sent here.">
                <input className={inputClass} value={form.email} onChange={set("email")} type="email" autoComplete="email" aria-invalid={!!errors.email} />
              </Field>
            </div>
          </section>

          <section className="rounded-[2rem] bg-surface p-6 sm:p-8">
            <h2 className="type-sub">Delivery</h2>
            {zones.isPending ? (
              <div className="mt-6 h-20 animate-pulse rounded-2xl bg-container" />
            ) : zones.isError ? (
              <p className="type-small mt-6 text-destructive">We couldn't load delivery options. Please refresh the page.</p>
            ) : zones.data.length === 0 ? (
              <p className="type-small mt-6 rounded-2xl bg-warning-soft p-4 text-warning">Online checkout is paused while delivery options are being set up. Please contact us to order.</p>
            ) : (
              <div role="radiogroup" aria-label="Delivery option" className="mt-6 grid gap-3">
                {zones.data.map((z) => {
                  const zFee = deliveryFeeFor(z, subtotal);
                  const byDistance = !z.is_pickup && !!quote.data?.live;
                  return (
                    <button
                      type="button"
                      role="radio"
                      aria-checked={zoneId === z.id}
                      key={z.id}
                      onClick={() => setZoneId(z.id)}
                      className={cn(
                        "flex items-center gap-4 rounded-2xl border p-4 text-left transition-colors",
                        zoneId === z.id ? "border-foreground bg-sage" : "border-border hover:border-foreground/40",
                      )}
                    >
                      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", zoneId === z.id ? "bg-forest text-forest-foreground" : "bg-container")}>
                        {z.is_pickup ? <Store className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="type-body block font-medium">{z.name}</span>
                        <span className="type-small block text-muted-foreground">
                          {z.notes || (z.is_pickup ? "Collect your order in person" : z.free_over != null ? `Free over ${formatGHS(z.free_over)}` : "Delivered to your address")}
                        </span>
                      </span>
                      <span className="type-small font-medium tabular-nums">{byDistance ? (zoneId === z.id && quote.data?.price != null ? formatGHS(fee) : "By distance") : zFee === 0 ? "Free" : formatGHS(zFee)}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {errors.zone && <p className="type-small mt-2 text-destructive">{errors.zone}</p>}
            <div className="mt-6 grid gap-5">
              {zone && !zone.is_pickup && <DeliveryLocationPicker value={dest} onChange={setDest} errors={destErrors} />}
              <Field label="Order notes (optional)">
                <textarea className={cn(inputClass, "h-20 py-3")} value={form.notes} onChange={set("notes")} maxLength={500} />
              </Field>
            </div>
          </section>
        </div>

        <aside className="lg:col-span-5">
          <div className="rounded-[2rem] bg-container p-6 sm:p-8 lg:sticky lg:top-28">
            <h2 className="type-sub">Order summary</h2>
            <ul className="mt-6 divide-y divide-border">
              {lines.map((l) => (
                <li key={l.productId} className="flex items-center gap-4 py-4">
                  <div className="h-16 w-14 shrink-0 overflow-hidden rounded-sm bg-surface">
                    <ProductImage src={l.image} alt={l.title} w={140} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <Link to="/product/$slug" params={{ slug: l.slug }} className="type-small block truncate font-medium hover:text-brand">{l.title}</Link>
                    <div className="mt-2 inline-flex items-center rounded-full border border-border bg-surface">
                      <button type="button" aria-label={`Decrease quantity of ${l.title}`} disabled={l.quantity <= 1} onClick={() => setQuantity(l.productId, l.quantity - 1)} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-container disabled:opacity-40">
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-7 text-center text-sm tabular-nums" aria-live="polite">{l.quantity}</span>
                      <button type="button" aria-label={`Increase quantity of ${l.title}`} disabled={l.quantity >= l.stock} onClick={() => setQuantity(l.productId, l.quantity + 1)} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-container disabled:opacity-40">
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="type-small tabular-nums">{formatGHS(l.price * l.quantity)}</span>
                    <button type="button" onClick={() => removeLine(l.productId)} aria-label={`Remove ${l.title} from your order`} className="type-small inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-destructive">
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="type-small mt-4 space-y-2 border-t border-border pt-4">
              <div className="flex justify-between"><dt className="text-muted-foreground">Subtotal</dt><dd className="tabular-nums">{formatGHS(subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted-foreground">{zone?.is_pickup ? "Collection" : "Delivery"}</dt><dd className="tabular-nums">{zone ? (waiting ? (quote.isFetching ? "Getting price…" : dest.lat == null ? "Set your location" : "Not available") : fee === 0 ? "Free" : formatGHS(fee)) : "—"}</dd></div>
              <div className="flex items-baseline justify-between border-t border-border pt-3"><dt className="type-body font-medium">Total</dt><dd className="type-sub tabular-nums">{formatGHS(total)}</dd></div>
            </dl>
            <p className="type-small mt-2 text-muted-foreground">Final prices and stock are confirmed by our system before payment.</p>
            {waiting && quote.data?.error && (
              <p role="alert" className="type-small mt-4 rounded-2xl bg-destructive/10 p-4 text-destructive">
                {quote.data.error}{" "}
                <button type="button" className="underline" onClick={() => void quote.refetch()}>Try again</button>
              </p>
            )}
            {serverError && <p role="alert" className="type-small mt-4 rounded-2xl bg-destructive/10 p-4 text-destructive">{serverError}</p>}
            <Button type="submit" variant="pepper" size="lg" className="mt-6 w-full" disabled={submitting || waiting || !zones.data?.length}>
              {submitting || (waiting && quote.isFetching) ? <Loader2 className="animate-spin" /> : <Lock />}
              {submitting ? "Connecting to Hubtel…" : !waiting ? `Pay ${formatGHS(total)}` : quote.isFetching ? "Getting delivery price…" : dest.lat == null ? "Set your delivery location" : "Delivery price unavailable"}
            </Button>
            <p className="type-label mt-4 text-center text-muted-foreground">You'll be taken to Hubtel to pay securely with Mobile Money or card</p>
            <p className="type-small mt-3 text-center">
              <Link to="/shop" className="link-line text-muted-foreground hover:text-foreground">Continue shopping</Link>
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}
