import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, LocateFixed, MapPin, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DeliveryMap, type LatLng } from "./DeliveryMap";
import { getDeliveryLookupStatus, searchDeliveryPlaces } from "@/lib/delivery.functions";
import type { DestinationDraft, DestinationField } from "@/lib/delivery-draft";
import { inGhana, normalizePlaceQuery, PLACE_QUERY_MIN, type PlaceResult } from "@/lib/geocode";
import { cn } from "@/lib/utils";

const inputClass =
  "type-body h-12 w-full rounded-2xl border border-input bg-surface px-4 outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-foreground focus:ring-4 focus:ring-ring/15 aria-[invalid=true]:border-destructive";

function Field({
  label,
  error,
  hint,
  id,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="type-label text-muted-foreground">
        {label}
      </label>
      <div className="mt-2">{children}</div>
      {error ? (
        <span id={`${id}-msg`} className="type-small mt-1.5 block text-destructive">
          {error}
        </span>
      ) : hint ? (
        <span id={`${id}-msg`} className="type-small mt-1.5 block text-muted-foreground">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

type Props = {
  value: DestinationDraft;
  onChange: (next: DestinationDraft) => void;
  /** Errors to show, usually from checkDestination() when the customer submits. */
  errors?: Partial<Record<DestinationField, string>>;
};

/**
 * Delivery location: place search (only when the owner has configured a geocoder), current location, a
 * draggable pin, and the address details a rider needs. Name and phone are collected by checkout itself.
 */
export function DeliveryLocationPicker({ value, onChange, errors = {} }: Props) {
  const lookupStatus = useServerFn(getDeliveryLookupStatus);
  const search = useServerFn(searchDeliveryPlaces);
  const [searchEnabled, setSearchEnabled] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[] | null>(null);
  const [busy, setBusy] = useState<"search" | "locate" | null>(null);
  const [notice, setNotice] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  const lastSearch = useRef(0);
  const latest = useRef(value);
  latest.current = value;

  useEffect(() => {
    let alive = true;
    lookupStatus()
      .then((s) => alive && setSearchEnabled(!!s?.search))
      .catch(() => alive && setSearchEnabled(false));
    return () => {
      alive = false;
    };
  }, [lookupStatus]);

  const set = (patch: Partial<DestinationDraft>) => onChange({ ...latest.current, ...patch });
  const setText =
    (k: "address" | "area" | "landmark" | "instructions") =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set({ [k]: e.target.value });

  const placePin = (p: LatLng, focus: boolean) => {
    if (!inGhana(p.lat, p.lng)) {
      setNotice({
        tone: "error",
        text: "That spot is outside Ghana. We only deliver within Ghana.",
      });
      return;
    }
    set({ lat: p.lat, lng: p.lng });
    if (focus) setFocusKey((k) => k + 1);
  };

  async function runSearch() {
    // Coordinates copied from GhanaPostGPS or Google Maps go straight to the pin.
    const at = query.match(/^\s*(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)\s*$/);
    if (at) {
      setResults(null);
      setNotice(null);
      placePin({ lat: Number(at[1]), lng: Number(at[2]) }, true);
      return;
    }
    const q = normalizePlaceQuery(query);
    if (!q) {
      setNotice({ tone: "error", text: `Type at least ${PLACE_QUERY_MIN} characters to search.` });
      return;
    }
    // One search per second at most, and only on an explicit submit (no search-as-you-type).
    if (Date.now() - lastSearch.current < 1000 || busy) return;
    lastSearch.current = Date.now();
    setBusy("search");
    setNotice(null);
    try {
      const res = await search({ data: { q } });
      if (!res.ok) {
        setResults(null);
        setNotice({ tone: "error", text: res.error });
      } else {
        setResults(res.data);
        if (res.data.length === 0)
          setNotice({
            tone: "info",
            text: "No places found. Try a nearby landmark or area, or tap the map.",
          });
      }
    } catch {
      setNotice({
        tone: "error",
        text: "Search isn't working right now. Use your current location or move the pin on the map.",
      });
    } finally {
      setBusy(null);
    }
  }

  function choose(r: PlaceResult) {
    const cur = latest.current;
    onChange({
      ...cur,
      lat: r.lat,
      lng: r.lng,
      address: cur.address.trim() ? cur.address : r.label.slice(0, 200),
    });
    setFocusKey((k) => k + 1);
    setResults(null);
    setNotice({ tone: "info", text: "Pin placed. Drag it to your exact gate or door if needed." });
  }

  function locate() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setNotice({
        tone: "error",
        text: "Your browser can't share your location. Search, or tap the map instead.",
      });
      return;
    }
    setBusy("locate");
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(null);
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (!inGhana(p.lat, p.lng)) {
          setNotice({
            tone: "error",
            text: "Your location appears to be outside Ghana. Search, or tap the map to place the pin.",
          });
          return;
        }
        const acc = Math.round(pos.coords.accuracy);
        // Computers often guess from the internet connection and can be kilometres out: don't pin that.
        if (acc > 1000) {
          setNotice({
            tone: "error",
            text: `Your device could only locate you within about ${Math.round(acc / 1000)} km, so we haven't placed a pin. Search for your area or tap the map. On a phone, turn on precise location and try again.`,
          });
          return;
        }
        placePin(p, true);
        setNotice({
          tone: "info",
          text:
            acc > 100
              ? `Your location is approximate (within about ${acc} m). Drag the pin to your exact gate or door.`
              : "Pin placed at your location. Drag it if it isn't quite right.",
        });
      },
      (err) => {
        setBusy(null);
        setNotice({
          tone: "error",
          text:
            err.code === err.PERMISSION_DENIED
              ? "Location access was blocked. Allow it in your browser settings, or search or tap the map instead."
              : "We couldn't find your location. Search, or tap the map to place the pin.",
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }

  const pin = value.lat != null && value.lng != null ? { lat: value.lat, lng: value.lng } : null;
  const aria = (k: DestinationField) => ({
    "aria-invalid": !!errors[k],
    "aria-describedby": `dl-${k}-msg`,
  });

  return (
    <div className="grid gap-5">
      <div>
        {searchEnabled && (
          <div className="flex gap-2" role="search">
            <label htmlFor="dl-search" className="sr-only">
              Search for your area, street or a landmark
            </label>
            <input
              id="dl-search"
              className={inputClass}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runSearch();
                }
              }}
              placeholder="Search area, street or landmark"
              autoComplete="off"
              maxLength={120}
            />
            <Button
              type="button"
              variant="outline"
              className="h-12 shrink-0 rounded-2xl"
              onClick={() => void runSearch()}
              disabled={busy === "search"}
            >
              {busy === "search" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span className="sr-only sm:not-sr-only">Search</span>
            </Button>
          </div>
        )}
        {results && results.length > 0 && (
          <ul
            className="mt-2 grid gap-1 rounded-2xl border border-border bg-surface p-1"
            aria-label="Search results"
          >
            {results.map((r) => (
              <li key={`${r.lat},${r.lng}`}>
                <button
                  type="button"
                  onClick={() => choose(r)}
                  className="type-small flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-container focus-visible:bg-container focus-visible:outline-none"
                >
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <span>{r.label}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {searchEnabled && (
          <a href="https://locationiq.com" target="_blank" rel="noreferrer" className="type-small mt-1.5 block text-muted-foreground underline">
            Search by LocationIQ.com
          </a>
        )}
        <Button
          type="button"
          variant="outline"
          className="mt-3 h-11 rounded-2xl"
          onClick={locate}
          disabled={busy === "locate"}
        >
          {busy === "locate" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LocateFixed className="h-4 w-4" />
          )}
          Use my current location
        </Button>
        <p
          role="status"
          aria-live="polite"
          className={cn(
            "type-small mt-2",
            notice?.tone === "error" ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {notice?.text ?? ""}
        </p>
      </div>

      <div>
        <DeliveryMap pin={pin} onPinChange={(p) => placePin(p, false)} focusKey={focusKey} />
        <p
          id="dl-pin-msg"
          className={cn(
            "type-small mt-1.5",
            errors.pin ? "text-destructive" : "text-muted-foreground",
          )}
        >
          {errors.pin ??
            (pin
              ? "Pin placed. Drag it to adjust."
              : "No pin yet. Search, use your location, or tap the map.")}
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field
            id="dl-address"
            label="Address"
            error={errors.address}
            hint="House number and street, or describe the place."
          >
            <input
              id="dl-address"
              className={inputClass}
              value={value.address}
              onChange={setText("address")}
              autoComplete="street-address"
              maxLength={200}
              {...aria("address")}
            />
          </Field>
        </div>
        <Field id="dl-area" label="GhanaPostGPS digital address" error={errors.area} hint="Your postal code. Don't know it? Type your area.">
          <input
            id="dl-area"
            className={inputClass}
            value={value.area}
            onChange={setText("area")}
            placeholder="e.g. GE-030-1234"
            maxLength={200}
            {...aria("area")}
          />
        </Field>
        <Field id="dl-landmark" label="Nearest landmark" error={errors.landmark}>
          <input
            id="dl-landmark"
            className={inputClass}
            value={value.landmark}
            onChange={setText("landmark")}
            placeholder="e.g. opposite the pharmacy"
            maxLength={200}
            {...aria("landmark")}
          />
        </Field>
        <div className="sm:col-span-2">
          <Field
            id="dl-instructions"
            label="Instructions for the rider (optional)"
            error={errors.instructions}
          >
            <textarea
              id="dl-instructions"
              className={cn(inputClass, "h-20 py-3")}
              value={value.instructions}
              onChange={setText("instructions")}
              maxLength={500}
              {...aria("instructions")}
            />
          </Field>
        </div>
      </div>
    </div>
  );
}
