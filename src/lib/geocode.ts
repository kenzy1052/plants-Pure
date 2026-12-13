/**
 * Place search for the delivery map: shared types and pure parsers (no network, no secrets).
 * The provider call itself lives in src/lib/server/geocode.server.ts so the provider URL and any key stay
 * on the server. Search runs only when the customer submits the search box (never as-you-type): the public
 * Nominatim policy forbids autocomplete, and paid providers bill per request.
 */

export type PlaceResult = { label: string; area: string; lat: number; lng: number };

/** Rough Ghana bounding box (same limits as invalidDestinationFields in delivery.ts). */
export const GHANA_BOUNDS = { south: 4.5, north: 11.2, west: -3.3, east: 1.3 } as const;

export const PLACE_QUERY_MIN = 3;
export const PLACE_QUERY_MAX = 120;
export const PLACE_RESULTS_MAX = 6;

export function inGhana(lat: number, lng: number): boolean {
  return (
    lat >= GHANA_BOUNDS.south &&
    lat <= GHANA_BOUNDS.north &&
    lng >= GHANA_BOUNDS.west &&
    lng <= GHANA_BOUNDS.east
  );
}

/** Trimmed, single-spaced query, or null when it is too short / too long to send. */
export function normalizePlaceQuery(q: string): string | null {
  const v = q.replace(/\s+/g, " ").trim();
  return v.length >= PLACE_QUERY_MIN && v.length <= PLACE_QUERY_MAX ? v : null;
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown): number =>
  typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;

function finish(list: PlaceResult[]): PlaceResult[] {
  const seen = new Set<string>();
  return list
    .filter(
      (p) => p.label && Number.isFinite(p.lat) && Number.isFinite(p.lng) && inGhana(p.lat, p.lng),
    )
    .filter((p) => {
      const k = `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .slice(0, PLACE_RESULTS_MAX);
}

/** Photon API (self-hosted Photon or a Photon-compatible provider): GeoJSON FeatureCollection. */
export function parsePhoton(json: unknown): PlaceResult[] {
  const features = (json as { features?: unknown })?.features;
  if (!Array.isArray(features)) return [];
  return finish(
    features.map((f) => {
      const p = ((f as { properties?: Record<string, unknown> })?.properties ?? {}) as Record<
        string,
        unknown
      >;
      const c = (f as { geometry?: { coordinates?: unknown } })?.geometry?.coordinates;
      const [lng, lat] = Array.isArray(c) ? [num(c[0]), num(c[1])] : [NaN, NaN];
      const street = [str(p.housenumber), str(p.street)].filter(Boolean).join(" ");
      const area = str(p.district) || str(p.locality) || str(p.city) || str(p.county);
      const parts = [str(p.name), street, area, str(p.state)].filter(Boolean);
      return { label: [...new Set(parts)].join(", "), area, lat, lng };
    }),
  );
}

/** Nominatim-format JSON array (self-hosted Nominatim or a Nominatim-compatible provider), with addressdetails=1. */
export function parseNominatim(json: unknown): PlaceResult[] {
  if (!Array.isArray(json)) return [];
  return finish(
    json.map((r) => {
      const o = (r ?? {}) as Record<string, unknown>;
      const a = ((o.address as Record<string, unknown>) ?? {}) as Record<string, unknown>;
      const area =
        str(a.suburb) ||
        str(a.neighbourhood) ||
        str(a.city_district) ||
        str(a.town) ||
        str(a.city) ||
        str(a.village);
      return { label: str(o.display_name), area, lat: num(o.lat), lng: num(o.lon) };
    }),
  );
}
