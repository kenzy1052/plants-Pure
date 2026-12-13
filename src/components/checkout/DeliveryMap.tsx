import { useEffect, useRef, useState } from "react";
import type { Map as LeafletMap, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import "./delivery-map.css";
import {
  MAP_ATTRIBUTION,
  MAP_FIX_URL,
  MAP_MAX_ZOOM,
  MAP_START,
  MAP_TILE_URL,
} from "@/lib/map-config";

export type LatLng = { lat: number; lng: number };

type Props = {
  /** Current delivery pin, or null when the customer hasn't placed one yet. */
  pin: LatLng | null;
  /** Called when the customer clicks the map or finishes dragging the pin. */
  onPinChange: (p: LatLng) => void;
  /** Bumped by the parent when the pin came from search / current location, so the map recentres on it. */
  focusKey: number;
  className?: string;
};

/**
 * Leaflet map with one draggable pin. Leaflet touches `window` when imported, so it is loaded in an effect
 * (browser only); the server renders an empty, sized frame.
 */
export function DeliveryMap({ pin, onPinChange, focusKey, className }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const L = useRef<typeof import("leaflet") | null>(null);
  const onChange = useRef(onPinChange);
  onChange.current = onPinChange;
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let cancelled = false;
    import("leaflet")
      .then((mod) => {
        const lf = (mod as { default?: typeof import("leaflet") }).default ?? mod;
        if (cancelled || !el.current) return;
        L.current = lf;
        const m = lf
          .map(el.current, { zoomControl: true, attributionControl: true })
          .setView([MAP_START.lat, MAP_START.lng], MAP_START.zoom);
        m.attributionControl.setPrefix(false);
        lf.tileLayer(MAP_TILE_URL, { maxZoom: MAP_MAX_ZOOM, attribution: MAP_ATTRIBUTION }).addTo(
          m,
        );
        m.on("click", (e) => onChange.current({ lat: e.latlng.lat, lng: e.latlng.lng }));
        map.current = m;
        setState("ready");
      })
      .catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  // Keep the marker in step with the pin.
  useEffect(() => {
    const lf = L.current;
    const m = map.current;
    if (!lf || !m) return;
    if (!pin) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      const icon = lf.divIcon({
        className: "pp-map-pin",
        html: '<span class="pp-map-pin__dot"></span>',
        iconSize: [32, 40],
        iconAnchor: [16, 38],
      });
      marker.current = lf
        .marker([pin.lat, pin.lng], {
          draggable: true,
          icon,
          title: "Delivery location",
          alt: "Delivery location pin",
        })
        .addTo(m);
      marker.current.on("dragend", () => {
        const p = marker.current!.getLatLng();
        onChange.current({ lat: p.lat, lng: p.lng });
      });
    } else {
      marker.current.setLatLng([pin.lat, pin.lng]);
    }
  }, [pin, state]);

  // Recentre when the pin came from search or GPS (not when the customer drags it).
  useEffect(() => {
    if (focusKey > 0 && pin && map.current)
      map.current.setView([pin.lat, pin.lng], Math.max(map.current.getZoom(), 16));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, state]);

  return (
    <div className={className}>
      <div className="pp-delivery-map relative overflow-hidden rounded-2xl border border-border bg-container">
        <div
          ref={el}
          className="h-full w-full"
          role="application"
          aria-label="Map: tap to place your delivery pin, then drag it to adjust"
        />
        {state !== "ready" && (
          <div className="type-small absolute inset-0 flex items-center justify-center p-4 text-center text-muted-foreground">
            {state === "loading"
              ? "Loading map…"
              : "The map couldn't load. Use your current location, or describe the place in the fields below."}
          </div>
        )}
      </div>
      <p className="type-small mt-1.5 text-muted-foreground">
        Wrong or missing on the map?{" "}
        <a
          className="underline underline-offset-2"
          href={MAP_FIX_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Report it to OpenStreetMap
        </a>
      </p>
    </div>
  );
}
