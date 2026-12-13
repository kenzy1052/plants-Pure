/** Tells the business about a newly PAID order: Telegram (instant) and e-mail (backup). Never throws. */
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalisePhone } from "../account-id";
import { esc, sendEmail } from "./email.server";

const env = (name: string) => (process.env[name] ?? "").trim().replace(/^["']+|["']+$/g, "").trim();

export async function alertNewOrder(admin: SupabaseClient, orderId: string) {
  try {
    const { data: o, error } = await admin
      .from("orders")
      .select("order_number, customer_name, customer_phone, delivery_address, notes, delivery_fee, total_amount, order_items(product_title, quantity), delivery_zones(name)")
      .eq("id", orderId)
      .single();
    if (error || !o) throw error ?? new Error("order not found");
    const zone = (Array.isArray(o.delivery_zones) ? o.delivery_zones[0] : o.delivery_zones) as { name: string } | null;
    const phone = o.customer_phone ? normalisePhone(o.customer_phone as string) : null;
    const text = [
      `NEW PAID ORDER #${o.order_number}`,
      `Total: GHS ${Number(o.total_amount).toFixed(2)} (delivery ${Number(o.delivery_fee).toFixed(2)})`,
      "",
      ...((o.order_items ?? []) as { product_title: string; quantity: number }[]).map((i) => `${i.quantity} x ${i.product_title}`),
      "",
      `Customer: ${o.customer_name}`,
      `Phone: ${o.customer_phone ?? "-"}`,
      phone ? `WhatsApp: https://wa.me/${phone}` : "",
      `Delivery: ${zone?.name ?? "-"}`,
      o.delivery_address ? String(o.delivery_address) : "",
      o.notes ? `Notes: ${o.notes}` : "",
    ].join("\n").slice(0, 4000);

    const jobs: Promise<unknown>[] = [];
    const token = env("TELEGRAM_BOT_TOKEN");
    for (const chat_id of token ? env("TELEGRAM_CHAT_ID").split(",").map((s) => s.trim()).filter(Boolean) : []) {
      jobs.push(
        fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id, text }),
          signal: AbortSignal.timeout(8_000),
        }).then((r) => {
          if (!r.ok) console.error("order alert: Telegram replied", r.status);
        }),
      );
    }
    const to = env("ORDER_ALERT_EMAIL");
    if (to) {
      jobs.push(
        sendEmail({ to, subject: `New paid order #${o.order_number}`, text, html: `<pre style="font-family:sans-serif;white-space:pre-wrap">${esc(text)}</pre>`, idempotencyKey: `order_alert:${orderId}` }).then((r) => {
          if (r.status !== "sent") console.error("order alert: e-mail not sent", r.status);
        }),
      );
    }
    if (!jobs.length) console.error("order alert: nothing configured");
    await Promise.allSettled(jobs);
  } catch (err) {
    console.error("order alert failed", err instanceof Error ? err.message : "unknown");
  }
}
