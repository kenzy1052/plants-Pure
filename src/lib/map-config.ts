/**
 * Map tiles for the delivery picker. Public settings (VITE_ variables are bundled into the browser).
 * Defaults to OpenStreetMap's standard tiles, which allow light use with visible attribution and the
 * browser's normal Referer (https://operations.osmfoundation.org/policies/tiles/). The URL is configurable
 * so the owner can switch to another tile provider without a code change, as that policy recommends.
 */
export const MAP_TILE_URL: string =
  (import.meta.env["VITE_MAP_TILE_URL"] as string | undefined)?.trim() ||
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export const MAP_ATTRIBUTION: string =
  (import.meta.env["VITE_MAP_ATTRIBUTION"] as string | undefined)?.trim() ||
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

export const MAP_MAX_ZOOM = 19;

/** Starting view before the customer places a pin: central Accra. Not a delivery default — no pin is set. */
export const MAP_START = { lat: 5.6037, lng: -0.187, zoom: 12 } as const;

/** Where customers can report wrong map data (recommended by the OSM tile policy). */
export const MAP_FIX_URL = "https://www.openstreetmap.org/fixthemap";
