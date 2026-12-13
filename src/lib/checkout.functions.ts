import { createServerFn } from "@tanstack/react-start";
import { optionalSupabaseUser } from "./auth-middleware";
import { z } from "zod";
import { checkoutSchema, contactSchema, paymentStatusSchema, referenceSchema } from "./schemas";

type Result<T> = { ok: true; data: T } | { ok: false; error: string; code: string };

function fail(err: unknown, fallback: string): { ok: false; error: string; code: string } {
  const e = err as { message?: string; code?: string; isPublic?: boolean } | null;
  if (e && e.isPublic) return { ok: false, error: e.message ?? fallback, code: e.code ?? "error" };
  console.error(fallback, err);
  return { ok: false, error: fallback, code: "error" };
}

/**
 * Starts a Hubtel payment. The browser sends WHAT it wants (products, quantities, delivery
 * option, contact details); the database computes prices, fees, stock and totals.
 * Returns the Hubtel checkout page to send the customer to.
 */
export const initializeCheckout = createServerFn({ method: "POST" })
  .middleware([optionalSupabaseUser])
  .inputValidator((input: unknown) => checkoutSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result<{ checkoutUrl: string; reference: string; orderNumber: number }>> => {
    try {
      const { getAdminClient, mapCheckoutDbError, PublicError } = await import("./server/payments.server");
      const { settlePreviousAttempts, startPaymentAttempt } = await import("./server/payment-lifecycle.server");
      const admin = getAdminClient();

      // With BikesDrop on, the server asks for the price itself. A fee sent by the browser is never charged.
      const { bikesDropEnabled, quoteFee } = await import("./server/bikesdrop.server");
      let liveFee: number | null = null;
      if (bikesDropEnabled()) {
        const { data: zone } = await admin.from("delivery_zones").select("fee, free_over, is_pickup").eq("id", data.zoneId).single();
        if (!zone) throw new PublicError("Please choose a delivery option.", "zone");
        if (!zone.is_pickup) {
          if (!data.dropoff) throw new PublicError("Please place the pin on your delivery location.", "no_pin");
          const { data: prices } = await admin.from("products").select("id, price").in("id", data.items.map((i) => i.productId));
          const subtotal = data.items.reduce((sum, i) => sum + Number(prices?.find((p) => p.id === i.productId)?.price ?? 0) * i.quantity, 0);
          const free = zone.free_over != null && subtotal >= Number(zone.free_over);
          liveFee = free ? 0 : await quoteFee(data.dropoff).catch((err) => {
            console.error("delivery quote failed", err);
            throw new PublicError("We couldn't get a delivery price. Please try again.", "quote_failed");
          });
          if (data.shownFee == null || Math.abs(liveFee - data.shownFee) >= 0.01)
            throw new PublicError(`The delivery price is now GHS ${liveFee.toFixed(2)}. Please check the total and pay again.`, "price_changed");
        }
      }

      const { data: order, error: orderError } = await admin.rpc(liveFee === null ? "create_checkout_order" : "create_quoted_order", {
        ...(liveFee === null ? {} : { p_fee: liveFee }),
        p_client_request_id: data.clientRequestId,
        p_user_id: context.userId,
        p_customer_name: data.customer.name,
        p_customer_phone: data.customer.phone,
        p_customer_email: data.customer.email,
        p_delivery_address: data.customer.address,
        p_delivery_zone_id: data.zoneId,
        p_notes: data.customer.notes ?? null,
        p_items: data.items.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
      });
      if (orderError) throw mapCheckoutDbError(orderError);
      const o = order as { order_id: string; order_number: number; payment_status: string };
      if (o.payment_status === "paid") throw new PublicError("This order has already been paid.", "already_paid");

      // If this is the same order coming back (browser Back button, a retry), make sure an earlier attempt
      // did not already succeed before any new payment is created.
      await settlePreviousAttempts(o.order_id);
      const started = await startPaymentAttempt({ orderId: o.order_id, orderNumber: o.order_number });
      return { ok: true, data: started };
    } catch (err) {
      return fail(err, "We couldn't start your payment. Please try again.");
    }
  });

/**
 * Verified status of ONE payment by its unguessable reference. Returns no personal data.
 * `hint: "cancelled"` means the customer arrived through Hubtel's cancel link; Hubtel is still asked before
 * the payment is marked cancelled.
 */
export const checkPaymentStatus = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => paymentStatusSchema.parse(input))
  .handler(async ({ data }) => {
    try {
      const { getPaymentStatus } = await import("./server/payment-lifecycle.server");
      const status = await getPaymentStatus(data.reference, { hint: data.hint });
      if (!status) return { ok: false as const, error: "We could not find that payment.", code: "not_found" };
      return { ok: true as const, data: status };
    } catch (err) {
      return fail(err, "We couldn't check your payment right now.");
    }
  });

/** "Try again" on the payment page: a new payment attempt for the SAME order (never a duplicate order). */
export const retryPayment = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => referenceSchema.parse(input))
  .handler(async ({ data }): Promise<Result<{ checkoutUrl: string; reference: string; orderNumber: number }>> => {
    try {
      const { retryPayment: retry } = await import("./server/payment-lifecycle.server");
      return { ok: true, data: await retry(data.reference) };
    } catch (err) {
      return fail(err, "We couldn't start your payment. Please try again.");
    }
  });

/** Contact form → e-mail to the business through Resend. Truthful result. */
export const sendContactMessage = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => contactSchema.parse(input))
  .handler(async ({ data }) => {
    if (data.website && data.website.trim() !== "") return { ok: true as const };
    const { sendEmail, contactEmail } = await import("./server/email.server");
    const { CONTACT } = await import("./business");
    const mail = contactEmail({ ...data, phone: data.phone || undefined });
    const result = await sendEmail({ to: CONTACT.email, ...mail, idempotencyKey: `contact-${data.clientRequestId}`, replyTo: data.email });
    if (result.status === "sent") return { ok: true as const };
    const fallback = `Please email ${CONTACT.email} or call ${CONTACT.phones[0].label}.`;
    if (result.status === "skipped") return { ok: false as const, error: `Messages can't be sent online right now. ${fallback}` };
    console.error("contact.send_failed", result.error);
    return { ok: false as const, error: `We couldn't send your message. Please try again, or ${fallback.toLowerCase()}` };
  });

/** Public order tracking by code (from the payment confirmation page / receipt email). */
export const trackOrder = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ code: z.string().trim().min(6).max(40) }).parse(input))
  .handler(async ({ data }) => {
    try {
      const { findOrderByTrackingCode } = await import("./server/payments.server");
      const order = await findOrderByTrackingCode(data.code);
      if (!order) return { ok: false as const, error: "We couldn't find an order with that code. Please check it and try again." };
      return { ok: true as const, data: order };
    } catch (err) {
      console.error("track.failed", err);
      return { ok: false as const, error: "Tracking isn't available right now. Please try again shortly." };
    }
  });

/** Customer confirms they received / collected their order (paid + dispatched → delivered). */
export const confirmOrderReceived = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ code: z.string().trim().min(6).max(40) }).parse(input))
  .handler(async ({ data }): Promise<Result<{ fulfillmentStatus: string }>> => {
    try {
      const { confirmOrderReceivedByCode } = await import("./server/payments.server");
      const res = await confirmOrderReceivedByCode(data.code);
      if (!res) return { ok: false, error: "We couldn't find that order.", code: "not_found" };
      return { ok: true, data: res };
    } catch (err) {
      return fail(err, "We couldn't update your order right now. Please try again.");
    }
  });
