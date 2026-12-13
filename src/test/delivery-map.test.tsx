import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { DeliveryMap } from "@/components/checkout/DeliveryMap";

// Real Leaflet in jsdom: checks it loads client-side, shows OSM attribution, and draws/moves the pin.
describe("DeliveryMap (Leaflet)", () => {
  it("loads, attributes OpenStreetMap, and shows the pin only once one is set", async () => {
    const onPin = vi.fn();
    const { container, rerender } = render(
      <DeliveryMap pin={null} onPinChange={onPin} focusKey={0} />,
    );
    await waitFor(() => expect(screen.queryByText("Loading map…")).toBeNull());
    expect(container.querySelector(".leaflet-container")).not.toBeNull();
    expect(container.querySelector(".leaflet-control-attribution")?.textContent).toMatch(
      /OpenStreetMap/,
    );
    expect(container.querySelector("img.leaflet-tile, .leaflet-tile-container")).not.toBeNull();
    expect(container.querySelector(".pp-map-pin")).toBeNull();

    rerender(<DeliveryMap pin={{ lat: 5.6, lng: -0.2 }} onPinChange={onPin} focusKey={1} />);
    await waitFor(() => expect(container.querySelector(".pp-map-pin")).not.toBeNull());
    expect(container.querySelector(".pp-map-pin")?.getAttribute("title")).toBe("Delivery location");

    rerender(<DeliveryMap pin={null} onPinChange={onPin} focusKey={1} />);
    await waitFor(() => expect(container.querySelector(".pp-map-pin")).toBeNull());
    expect(screen.getByRole("link", { name: /report it to openstreetmap/i })).toHaveAttribute(
      "href",
      "https://www.openstreetmap.org/fixthemap",
    );
  });
});
