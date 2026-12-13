import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const lookup = vi.fn();
const search = vi.fn();

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/delivery.functions", () => ({
  getDeliveryLookupStatus: (...a: unknown[]) => lookup(...a),
  searchDeliveryPlaces: (...a: unknown[]) => search(...a),
}));
// The real map needs Leaflet and a browser layout; a stub lets tests "tap" the map.
vi.mock("@/components/checkout/DeliveryMap", () => ({
  DeliveryMap: ({ onPinChange }: { onPinChange: (p: { lat: number; lng: number }) => void }) => (
    <div>
      <button type="button" onClick={() => onPinChange({ lat: 5.65, lng: -0.15 })}>
        tap map in Accra
      </button>
      <button type="button" onClick={() => onPinChange({ lat: 6.13, lng: 1.6 })}>
        tap map in Lomé
      </button>
    </div>
  ),
}));

import { DeliveryLocationPicker } from "@/components/checkout/DeliveryLocationPicker";
import { checkDestination, EMPTY_DESTINATION, type DestinationDraft } from "@/lib/delivery-draft";

let latest: DestinationDraft = EMPTY_DESTINATION;
function Harness({ initial = EMPTY_DESTINATION }: { initial?: DestinationDraft }) {
  const [v, setV] = useState(initial);
  latest = v;
  return <DeliveryLocationPicker value={v} onChange={setV} />;
}

function mockGeolocation(impl: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: vi.fn(impl) },
  });
}

beforeEach(() => {
  lookup.mockReset();
  search.mockReset();
  latest = EMPTY_DESTINATION;
});

describe("DeliveryLocationPicker", () => {
  it("hides search when no geocoder is configured but still allows tapping the map", async () => {
    lookup.mockResolvedValue({ search: false });
    render(<Harness />);
    await waitFor(() => expect(lookup).toHaveBeenCalled());
    expect(screen.queryByPlaceholderText(/search area/i)).toBeNull();
    fireEvent.click(screen.getByText("tap map in Accra"));
    expect(latest).toMatchObject({ lat: 5.65, lng: -0.15 });
    expect(screen.getByText(/pin placed\. drag it to adjust/i)).toBeInTheDocument();
  });

  it("rejects a pin outside Ghana", async () => {
    lookup.mockResolvedValue({ search: false });
    render(<Harness />);
    fireEvent.click(screen.getByText("tap map in Lomé"));
    expect(latest.lat).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent(/outside Ghana/i);
  });

  it("searches only on submit, then a chosen result sets the pin and fills empty fields", async () => {
    lookup.mockResolvedValue({ search: true });
    search.mockResolvedValue({
      ok: true,
      data: [
        { label: "Osu Castle, Osu, Greater Accra Region", area: "Osu", lat: 5.5571, lng: -0.1781 },
      ],
    });
    render(<Harness initial={{ ...EMPTY_DESTINATION, address: "House 4, Castle Rd" }} />);
    const box = await screen.findByPlaceholderText(/search area/i);
    fireEvent.change(box, { target: { value: "osu castle" } });
    expect(search).not.toHaveBeenCalled(); // no search-as-you-type
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(search).toHaveBeenCalledWith({ data: { q: "osu castle" } }));
    fireEvent.click(await screen.findByText("Osu Castle, Osu, Greater Accra Region"));
    expect(latest).toMatchObject({
      lat: 5.5571,
      lng: -0.1781,
      area: "",
      address: "House 4, Castle Rd",
    });
  });

  it("shows the server's message when search fails", async () => {
    lookup.mockResolvedValue({ search: true });
    search.mockResolvedValue({
      ok: false,
      code: "unavailable",
      error: "Search isn't working right now.",
    });
    render(<Harness />);
    const box = await screen.findByPlaceholderText(/search area/i);
    fireEvent.change(box, { target: { value: "Madina" } });
    fireEvent.click(screen.getByRole("button", { name: /search/i }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Search isn't working right now."),
    );
  });

  it("uses the current location and warns when it is approximate", async () => {
    lookup.mockResolvedValue({ search: false });
    mockGeolocation((ok) =>
      ok({ coords: { latitude: 5.6, longitude: -0.2, accuracy: 350 } } as GeolocationPosition),
    );
    render(<Harness />);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /use my current location/i })),
    );
    expect(latest).toMatchObject({ lat: 5.6, lng: -0.2 });
    expect(screen.getByRole("status")).toHaveTextContent(/approximate \(within about 350 m\)/);
  });

  it("explains a blocked location permission", async () => {
    lookup.mockResolvedValue({ search: false });
    mockGeolocation((_ok, fail) =>
      fail({ code: 1, PERMISSION_DENIED: 1, message: "denied" } as GeolocationPositionError),
    );
    render(<Harness />);
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: /use my current location/i })),
    );
    expect(screen.getByRole("status")).toHaveTextContent(/blocked/i);
    expect(latest.lat).toBeNull();
  });
});

describe("checkDestination", () => {
  it("requires a pin, address, area and landmark", () => {
    const r = checkDestination(EMPTY_DESTINATION);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["address", "area", "landmark", "pin"]);
  });
  it("returns a trimmed Destination when complete", () => {
    const r = checkDestination({
      address: " 12 Oxford St ",
      area: "Osu",
      landmark: "Mall",
      instructions: "  ",
      lat: 5.56,
      lng: -0.18,
    });
    expect(r).toEqual({
      ok: true,
      value: {
        address: "12 Oxford St",
        area: "Osu",
        landmark: "Mall",
        instructions: undefined,
        lat: 5.56,
        lng: -0.18,
      },
    });
  });
});
