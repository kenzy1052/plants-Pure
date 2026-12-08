import { createFileRoute } from "@tanstack/react-router";

/** The address Hubtel connected from, as seen by our host. Informational unless HUBTEL_ENFORCE_CALLBACK_IP=true. */
function clientIp(request: Request): string | null {
  const direct = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("cf-connecting-ip");
  if (direct) return direct.trim();
  const fwd = request.headers.get("x-forwarded-for");
  return fwd ? (fwd.split(",")[0] ?? "").trim() || null : null;
}

/**
 * Hubtel Online Checkout callback.  POST /api/public/webhooks/hubtel/<token>
 *
 * <token> is a per-payment secret we put in the callbackUrl when the payment was created (Hubtel's callbacks
 * carry no signature). The body is only a HINT: it is saved, then the payment is verified with Hubtel's
 * status check and only that answer changes anything. See payment-lifecycle.server.ts.
 */
export const Route = createFileRoute("/api/public/webhooks/hubtel/$token")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        const { handleHubtelCallback, plog } = await import("@/lib/server/payment-lifecycle.server");
        try {
          const raw = await request.text();
          const res = await handleHubtelCallback({ raw, token: params.token, clientIp: clientIp(request), hasSignatureHeader: request.headers.has("hubtel-signature") });
          return Response.json(res.body, { status: res.status });
        } catch (err) {
          // Something on OUR side failed (for example the database). A 500 lets Hubtel retry the callback.
          plog("callback_error", { err: err instanceof Error ? err.message : "error" });
          return Response.json({ error: "processing_failed" }, { status: 500 });
        }
      },
    },
  },
});
