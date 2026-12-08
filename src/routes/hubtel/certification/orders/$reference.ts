import { createFileRoute } from "@tanstack/react-router";

/**
 * Hubtel SANDBOX integration check:  GET /hubtel/certification/orders/<clientReference>
 * Returns { fulfilments, status } from what we really stored (1 and "paid" only for a verified payment).
 * Disabled (404) unless HUBTEL_ENV=sandbox AND HUBTEL_CERTIFICATION_ROUTE=true. Never enable in production.
 */
export const Route = createFileRoute("/hubtel/certification/orders/$reference")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        if (process.env["HUBTEL_ENV"] !== "sandbox" || process.env["HUBTEL_CERTIFICATION_ROUTE"] !== "true") return new Response("Not found", { status: 404 });
        if (!/^PP\d{1,10}H[0-9a-f]{12}$/.test(params.reference)) return Response.json({ error: "invalid_reference" }, { status: 400 });
        const { certificationLookup } = await import("@/lib/server/payment-lifecycle.server");
        const result = await certificationLookup(params.reference);
        return result ? Response.json(result) : Response.json({ error: "not_found" }, { status: 404 });
      },
    },
  },
});
