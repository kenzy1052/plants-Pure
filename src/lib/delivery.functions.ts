import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { PLACE_QUERY_MAX, PLACE_QUERY_MIN, type PlaceResult } from "./geocode";

/** Whether place search is switched on (GEOCODER_URL set on the server). The map works either way. */
export const getDeliveryLookupStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { loadGeocoderConfig } = await import("./server/geocode.server");
  return { search: loadGeocoderConfig() !== null };
});

const searchSchema = z.object({ q: z.string().trim().min(PLACE_QUERY_MIN).max(PLACE_QUERY_MAX) });

/** Place search for the delivery map. Called only when the customer submits the search box. */
export const searchDeliveryPlaces = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => searchSchema.parse(input))
  .handler(
    async ({
      data,
    }): Promise<{ ok: true; data: PlaceResult[] } | { ok: false; code: string; error: string }> => {
      const { searchPlaces, GeocoderError } = await import("./server/geocode.server");
      try {
        return { ok: true, data: await searchPlaces(data.q) };
      } catch (err) {
        const code = err instanceof GeocoderError ? err.code : "unavailable";
        if (!(err instanceof GeocoderError)) console.error("place search failed", err);
        const error =
          code === "not_configured"
            ? "Search isn't available. Use your current location or move the pin on the map."
            : code === "invalid_query"
              ? `Type at least ${PLACE_QUERY_MIN} characters.`
              : "Search isn't working right now. Use your current location or move the pin on the map.";
        return { ok: false, code, error };
      }
    },
  );

const quoteSchema = z.object({ lat: z.number().min(4.5).max(11.2).optional(), lng: z.number().min(-3.3).max(1.3).optional() });

/** live=false means BikesDrop is not switched on, so the delivery option's own fee applies. */
export const getDeliveryQuote = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => quoteSchema.parse(input))
  .handler(async ({ data }): Promise<{ live: boolean; price: number | null; error?: string }> => {
    const { bikesDropEnabled, quoteFee } = await import("./server/bikesdrop.server");
    if (!bikesDropEnabled()) return { live: false, price: null };
    if (data.lat == null || data.lng == null) return { live: true, price: null };
    try {
      const { allow } = await import("./server/limit.server");
      if (!allow(getRequest(), "quote", 20, 60_000)) return { live: true, price: null, error: "Too many tries. Wait a minute, then try again." };
      return { live: true, price: await quoteFee({ lat: data.lat, lng: data.lng }) };
    } catch (err) {
      console.error("delivery quote failed", err);
      const code = (err as { code?: string }).code ?? "OTHER";
      return { live: true, price: null, error: `We couldn't get a delivery price. Try again, or contact us. (code ${code})` };
    }
  });
