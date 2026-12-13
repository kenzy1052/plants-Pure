/** BikesDrop price quotes (POST /apiVendorQuote). Keys stay on the server. */
const BASE = "https://us-central1-pharmaghana-913f6.cloudfunctions.net";

/** Values pasted into a hosting dashboard often pick up spaces or quotes. */
const env = (name: string) => (process.env[name] ?? "").trim().replace(/^["']+|["']+$/g, "").trim();

/** `code` is safe to show on screen: it says what failed without revealing any key. */
export class QuoteError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export const bikesDropEnabled = () => !!env("BIKESDROP_API_KEY");

/** The live fee in GHS from the shop to the customer's pin. Throws QuoteError when there is no trustworthy price. */
export async function quoteFee(dropoff: { lat: number; lng: number }): Promise<number> {
  const secret = env("BIKESDROP_API_SECRET");
  const lat = env("BIKESDROP_PICKUP_LAT");
  const lng = env("BIKESDROP_PICKUP_LNG");
  if (!secret) throw new QuoteError("NO-SECRET");
  if (!lat || !lng || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) throw new QuoteError("NO-PICKUP");
  let res: Response;
  try {
    res = await fetch(`${BASE}/apiVendorQuote`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`${env("BIKESDROP_API_KEY")}:${secret}`).toString("base64")}` },
      body: JSON.stringify({ pickupLat: Number(lat), pickupLng: Number(lng), dropoffLat: dropoff.lat, dropoffLng: dropoff.lng }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new QuoteError("NETWORK");
  }
  const text = await res.text();
  if (!res.ok) {
    console.error("BikesDrop replied", res.status, text.slice(0, 300));
    throw new QuoteError(res.status === 401 || res.status === 403 ? "KEYS" : `HTTP-${res.status}`);
  }
  let q: { price?: unknown; currency?: unknown } = {};
  try {
    q = JSON.parse(text);
  } catch {
    /* handled below */
  }
  if (typeof q.price !== "number" || !(q.price > 0) || q.currency !== "GHS") {
    console.error("BikesDrop unusable reply", text.slice(0, 300));
    throw new QuoteError("BAD-REPLY");
  }
  return Math.round(q.price * 100) / 100;
}
