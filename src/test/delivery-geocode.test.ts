import { beforeEach, describe, expect, it, vi } from "vitest";
import { inGhana, normalizePlaceQuery, parseNominatim, parsePhoton } from "@/lib/geocode";
import { invalidDestinationFields } from "@/lib/delivery";
import {
  buildSearchUrl,
  clearGeocodeCache,
  GeocoderError,
  loadGeocoderConfig,
  searchPlaces,
} from "@/lib/server/geocode.server";

const photonOsu = {
  type: "FeatureCollection",
  features: [
    {
      geometry: { coordinates: [-0.1781, 5.5571] },
      properties: {
        name: "Osu Castle",
        district: "Osu",
        city: "Accra",
        state: "Greater Accra Region",
      },
    },
    {
      geometry: { coordinates: [-0.1781, 5.5571] },
      properties: { name: "Duplicate", city: "Accra" },
    },
    { geometry: { coordinates: [2.35, 48.85] }, properties: { name: "Paris" } },
    { geometry: { coordinates: ["x", 5] }, properties: { name: "Broken" } },
  ],
};

describe("place parsers", () => {
  it("parses Photon, keeps Ghana only, drops duplicates and broken rows", () => {
    const r = parsePhoton(photonOsu);
    expect(r).toEqual([
      { label: "Osu Castle, Osu, Greater Accra Region", area: "Osu", lat: 5.5571, lng: -0.1781 },
    ]);
  });

  it("parses Nominatim format", () => {
    const r = parseNominatim([
      {
        display_name: "Kotoka International Airport, Airport Residential Area, Accra",
        lat: "5.6052",
        lon: "-0.1668",
        address: { suburb: "Airport Residential Area", city: "Accra" },
      },
      { display_name: "Lomé", lat: "6.13", lon: "1.6" },
    ]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ area: "Airport Residential Area", lat: 5.6052, lng: -0.1668 });
  });

  it("returns [] for unexpected shapes", () => {
    expect(parsePhoton(null)).toEqual([]);
    expect(parsePhoton({ features: "no" })).toEqual([]);
    expect(parseNominatim({})).toEqual([]);
  });

  it("normalises queries and bounds", () => {
    expect(normalizePlaceQuery("  East   Legon ")).toBe("East Legon");
    expect(normalizePlaceQuery("ab")).toBeNull();
    expect(normalizePlaceQuery("x".repeat(121))).toBeNull();
    expect(inGhana(5.6, -0.18)).toBe(true);
    expect(inGhana(6.13, 1.6)).toBe(false);
  });
});

describe("destination validator (delivery.ts)", () => {
  const ok = {
    address: "12 Oxford St",
    area: "Osu",
    landmark: "Near the mall",
    lat: 5.56,
    lng: -0.18,
  };
  it("accepts a complete Ghana destination", () =>
    expect(invalidDestinationFields(ok)).toEqual([]));
  it("names every bad field", () => {
    expect(
      invalidDestinationFields({
        ...ok,
        address: " ",
        landmark: "",
        lat: NaN,
        lng: 10,
        instructions: "x".repeat(501),
      }).sort(),
    ).toEqual(["address", "instructions", "landmark", "lat", "lng"].sort());
  });
});

describe("geocoder config", () => {
  it("is off without GEOCODER_URL", () => expect(loadGeocoderConfig({})).toBeNull());
  it("refuses http and the public OSM / Photon servers", () => {
    expect(loadGeocoderConfig({ GEOCODER_URL: "http://geo.example.com/api" })).toBeNull();
    expect(
      loadGeocoderConfig({ GEOCODER_URL: "https://nominatim.openstreetmap.org/search" }),
    ).toBeNull();
    expect(loadGeocoderConfig({ GEOCODER_URL: "https://photon.komoot.io/api" })).toBeNull();
  });
  it("builds Photon and Nominatim requests limited to Ghana", () => {
    const p = new URL(
      buildSearchUrl(loadGeocoderConfig({ GEOCODER_URL: "https://geo.example.com/api" })!, "Osu"),
    );
    expect(p.searchParams.get("q")).toBe("Osu");
    expect(p.searchParams.get("bbox")).toBe("-3.3,4.5,1.3,11.2");
    const n = new URL(
      buildSearchUrl(
        loadGeocoderConfig({
          GEOCODER_URL: "https://geo.example.com/v1/search?key=SECRET",
          GEOCODER_KIND: "nominatim",
        })!,
        "Osu",
      ),
    );
    expect(n.searchParams.get("key")).toBe("SECRET");
    expect(n.searchParams.get("countrycodes")).toBe("gh");
    expect(n.searchParams.get("bounded")).toBe("1");
  });
});

describe("searchPlaces", () => {
  const env = { GEOCODER_URL: "https://geo.example.com/api", APP_URL: "https://shop.example.com" };
  beforeEach(() => clearGeocodeCache());

  it("throws not_configured / invalid_query before any network call", async () => {
    const fetchImpl = vi.fn();
    await expect(searchPlaces("Osu", { env: {}, fetchImpl })).rejects.toMatchObject({
      code: "not_configured",
    });
    await expect(searchPlaces("a", { env, fetchImpl })).rejects.toMatchObject({
      code: "invalid_query",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("identifies the app, parses, and caches repeat queries", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify(photonOsu), { status: 200 }));
    const a = await searchPlaces("Osu castle", {
      env,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const b = await searchPlaces("  osu   CASTLE ", {
      env,
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(a).toEqual(b);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const init = (fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect((init.headers as Record<string, string>)["User-Agent"]).toContain(
      "PlantsAndPure-Checkout",
    );
  });

  it("maps provider failures to unavailable without leaking the body", async () => {
    const bad = vi.fn(async () => new Response("upstream secret detail", { status: 500 }));
    const err = await searchPlaces("Osu", { env, fetchImpl: bad as unknown as typeof fetch }).catch(
      (e) => e,
    );
    expect(err).toBeInstanceOf(GeocoderError);
    expect(err.message).toBe("unavailable");
    const down = vi.fn(async () => {
      throw new Error("ECONNRESET");
    });
    await expect(
      searchPlaces("Osu", { env, fetchImpl: down as unknown as typeof fetch }),
    ).rejects.toMatchObject({ code: "unavailable" });
  });
});
