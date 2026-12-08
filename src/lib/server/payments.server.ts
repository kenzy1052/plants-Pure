import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "../supabase-config";
import { parseTrackingCode, trackingCode } from "../tracking";

/**
 * Server-only helpers shared by checkout, tracking and the payment lifecycle.
 * The payment provider (Hubtel) lives in hubtel.server.ts and payment-lifecycle.server.ts; the database state
 * machine (create_checkout_order, begin_payment_attempt, apply_payment_result, …) lives in Postgres.
 */

export class PublicError extends Error {
  readonly isPublic = true;
  constructor(message: string, public code = "error") {
    super(message);
  }
}

export function getAdminClient(): SupabaseClient {
  const key = process.env["SUPABASE_SERVICE_ROLE_KEY"] || process.env["PP_SUPABASE_SERVICE_ROLE_KEY"];
  if (!key) throw new PublicError("Checkout is not available right now. Please try again shortly.", "not_configured");
  return createClient(process.env["SUPABASE_URL"] || SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function mapCheckoutDbError(error: { message?: string; details?: string | null } | null | undefined): PublicError {
  switch ((error?.message ?? "").trim()) {
    case "INVALID_ITEMS":
      return new PublicError("Your cart is empty or contains an invalid item.", "invalid_items");
    case "INVALID_CUSTOMER_DETAILS":
      return new PublicError("Please check your name, phone number, email and delivery address.", "invalid_customer_details");
    case "PRODUCT_UNAVAILABLE":
      return new PublicError("One of the products in your cart is no longer available. Please review your cart.", "product_unavailable");
    case "INSUFFICIENT_STOCK":
      return new PublicError("Some items are no longer available in the quantity you requested.", "insufficient_stock");
    case "DELIVERY_ZONE_INVALID":
      return new PublicError("Please choose a valid delivery option.", "delivery_zone_invalid");
    case "IDEMPOTENCY_KEY_CONFLICT":
      return new PublicError("This checkout was already submitted. Please refresh and try again.", "duplicate_request");
    case "PAYMENT_INIT_IN_PROGRESS":
      return new PublicError("Your payment is already being set up. Please wait a few seconds and try again.", "payment_in_progress");
    case "ORDER_NOT_PAYABLE":
      return new PublicError("This order can no longer be paid. Please start a new checkout.", "order_not_payable");
    default:
      return new PublicError("Something went wrong setting up your payment. Please try again.", "upstream");
  }
}

export type TrackedOrder = {
  code: string;
  orderNumber: number;
  placedAt: string;
  paidAt: string | null;
  paymentStatus: string;
  fulfillmentStatus: string;
  total: number;
  deliveryFee: number;
  zoneName: string | null;
  isPickup: boolean;
  items: { title: string; quantity: number }[];
};

/** Looks an order up by its tracking code. Returns no personal data (no name, phone, email or address). */
export async function findOrderByTrackingCode(raw: string): Promise<TrackedOrder | null> {
  const parsed = parseTrackingCode(raw);
  if (!parsed) return null;
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("orders")
    .select("order_number, public_id, created_at, paid_at, payment_status, fulfillment_status, total_amount, delivery_fee, order_items(product_title, quantity), delivery_zones(name, is_pickup)")
    .eq("order_number", parsed.orderNumber)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const code = trackingCode(data.order_number as number, data.public_id as string);
  if (code !== `PP-${parsed.orderNumber}-${parsed.prefix.toUpperCase()}`) return null;
  const zone = (Array.isArray(data.delivery_zones) ? data.delivery_zones[0] : data.delivery_zones) as { name: string; is_pickup: boolean } | null;
  return {
    code,
    orderNumber: data.order_number as number,
    placedAt: data.created_at as string,
    paidAt: (data.paid_at as string) ?? null,
    paymentStatus: data.payment_status as string,
    fulfillmentStatus: data.fulfillment_status as string,
    total: Number(data.total_amount),
    deliveryFee: Number(data.delivery_fee),
    zoneName: zone?.name ?? null,
    isPickup: Boolean(zone?.is_pickup),
    items: ((data.order_items ?? []) as { product_title: string; quantity: number }[]).map((i) => ({ title: i.product_title, quantity: i.quantity })),
  };
}


/**
 * The customer confirms they have received (or collected) their order. Only an order that is paid
 * and currently "dispatched" can move to "delivered"; the tracking code (derived from the order's
 * unguessable public_id) is the proof of ownership, exactly as on the public tracking page.
 */
export async function confirmOrderReceivedByCode(raw: string): Promise<{ fulfillmentStatus: string } | null> {
  const found = await findOrderByTrackingCode(raw);
  if (!found) return null;
  if (found.paymentStatus !== "paid") throw new PublicError("This order hasn't been paid yet.", "not_paid");
  if (found.fulfillmentStatus === "delivered") return { fulfillmentStatus: "delivered" };
  if (found.fulfillmentStatus !== "dispatched") {
    throw new PublicError("This order hasn't been sent out yet, so it can't be marked as received.", "not_dispatched");
  }
  const admin = getAdminClient();
  const { data, error } = await admin
    .from("orders")
    .update({ fulfillment_status: "delivered", updated_at: new Date().toISOString() })
    .eq("order_number", found.orderNumber)
    .eq("fulfillment_status", "dispatched") // never overwrites a status staff changed in the meantime
    .select("fulfillment_status")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new PublicError("This order's status just changed. Please refresh and try again.", "status_changed");
  return { fulfillmentStatus: "delivered" };
}
