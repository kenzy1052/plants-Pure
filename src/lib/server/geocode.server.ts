/**
 * Server-side place search for the delivery map. Off until the owner chooses a provider:
 *   GEOCODER_URL   full search endpoint, including any API key in its query string (server-only).
 *                  e.g. https://photon.example.com/api  or  https://<provider>/v1/search?key=...
 *   GEOCODER_KIND  "photon" (default) or "nominatim" — the response format of that endpoint.
 * Do not point this at the public nominatim.openstreetmap.org or photon.komoot.io servers: the Nominatim
 * policy bars use built into vibe-coding platforms and asks for 1 request/second per app, and the public
 * Photon server is for demos/testing only. See AI_HANDOVER.md.
 */
import {
  GHANA_BOUNDS,
  normalizePlaceQuery,
  parseNominatim,
  parsePhoton,
  type PlaceResult,
} from "../geocode";

export type GeocoderConfig = { url: string; kind: "photon" | "nominatim"; userAgent: string };

export function loadGeocoderConfig(
  e: Record<string, string | undefined> = process.env,
): GeocoderConfig | null {
  const url = (e["GEOCODER_URL"] ?? "").trim();
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  if (/(^|\.)nominatim\.openstreetmap\.org$|(^|\.)photon\.komoot\.io$/i.test(parsed.hostname))
    return null;
  const kind =
    (e["GEOCODER_KIND"] ?? "photon").trim().toLowerCase() === "nominatim" ? "nominatim" : "photon";
  const app = (e["APP_URL"] ?? "").trim();
  return { url, kind, userAgent: `PlantsAndPure-Checkout/1.0${app ? ` (+${app})` : ""}` };
}

/** Builds the provider request: query, result limit and a Ghana bounding box in that format's parameters. */
export function buildSearchUrl(cfg: GeocoderConfig, q: string, limit = 6): string {
  const u = new URL(cfg.url);
  const { south, north, west, east } = GHANA_BOUNDS;
  u.searchParams.set("q", q);
  u.searchParams.set("limit", String(limit));
  if (cfg.kind === "photon") {
    u.searchParams.set("bbox", `${west},${south},${east},${north}`);
    u.searchParams.set("lang", "en");
  } else {
    u.searchParams.set("format", "json");
    u.searchParams.set("addressdetails", "1");
    u.searchParams.set("countrycodes", "gh");
    u.searchParams.set("viewbox", `${west},${north},${east},${south}`);
    u.searchParams.set("bounded", "1");
  }
  return u.toString();
}

const CACHE_MAX = 200;
const CACHE_MS = 24 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; results: PlaceResult[] }>();

export class GeocoderError extends Error {
  constructor(public code: "not_configured" | "invalid_query" | "unavailable") {
    super(code);
  }
}

/**
 * Searches places in Ghana. Results are cached per server instance (repeat queries must not hit the provider again).
 * Throws GeocoderError; never returns provider error bodies to the browser.
 */
export async function searchPlaces(
  rawQuery: string,
  deps: {
    env?: Record<string, string | undefined>;
    fetchImpl?: typeof fetch;
    now?: () => number;
  } = {},
): Promise<PlaceResult[]> {
  const cfg = loadGeocoderConfig(deps.env);
  if (!cfg) throw new GeocoderError("not_configured");
  const q = normalizePlaceQuery(rawQuery);
  if (!q) throw new GeocoderError("invalid_query");

  const now = deps.now ?? Date.now;
  const key = `${cfg.kind}|${cfg.url}|${q.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && now() - hit.at < CACHE_MS) return hit.results;

  const doFetch = deps.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await doFetch(buildSearchUrl(cfg, q), {
      headers: { "User-Agent": cfg.userAgent, Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
  } catch {
    throw new GeocoderError("unavailable");
  }
  if (!res.ok) throw new GeocoderError("unavailable");
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new GeocoderError("unavailable");
  }
  const results = cfg.kind === "photon" ? parsePhoton(json) : parseNominatim(json);

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(key, { at: now(), results });
  return results;
}

/** Test hook. */
export function clearGeocodeCache() {
  cache.clear();
}
