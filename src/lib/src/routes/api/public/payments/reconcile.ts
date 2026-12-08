import { timingSafeEqual } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";

function authorised(request: Request): "ok" | "denied" | "not_configured" {
  const secret = process.env["PAYMENT_RECONCILE_SECRET"] ?? "";
  if (secret.length < 24) return "not_configured";
  const header = request.headers.get("authorization") ?? "";
  const given = Buffer.from(header.startsWith("Bearer ") ? header.slice(7) : "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected) ? "ok" : "denied";
}

/**
 * Payment recovery job.  POST /api/public/payments/reconcile   (Authorization: Bearer $PAYMENT_RECONCILE_SECRET)
 *
 * Called every minute by the Netlify scheduled function (netlify/functions/reconcile-hubtel-payments.mts) or by
 * any external cron. It asks Hubtel about payments that are due a check (missing callbacks, abandoned
 * checkouts, customers who closed the browser) and applies what Hubtel says. Safe to call as often as you
 * like: work is leased per payment and every outcome is idempotent.
 */
export const Route = createFileRoute("/api/public/payments/reconcile")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = authorised(request);
        if (auth === "not_configured") return Response.json({ error: "not_configured" }, { status: 503 });
        if (auth === "denied") return Response.json({ error: "unauthorized" }, { status: 401 });
        const { reconcilePayments, plog } = await import("@/lib/server/payment-lifecycle.server");
        try {
          const summary = await reconcilePayments({ limit: 10 });
          return Response.json({ ok: true, ...summary });
        } catch (err) {
          plog("reconcile_error", { err: err instanceof Error ? err.message : "error" });
          return Response.json({ ok: false, error: "reconcile_failed" }, { status: 500 });
        }
      },
    },
  },
});
