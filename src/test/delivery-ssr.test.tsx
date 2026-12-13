// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/delivery.functions", () => ({
  getDeliveryLookupStatus: vi.fn(),
  searchDeliveryPlaces: vi.fn(),
}));

import { DeliveryLocationPicker } from "@/components/checkout/DeliveryLocationPicker";
import { EMPTY_DESTINATION } from "@/lib/delivery-draft";

// Leaflet needs `window`; the picker must still render on the server (no window here) and load the map later.
describe("delivery picker server render", () => {
  it("renders without window and shows the map placeholder", () => {
    expect(typeof window).toBe("undefined");
    const html = renderToString(
      <DeliveryLocationPicker value={EMPTY_DESTINATION} onChange={() => {}} />,
    );
    expect(html).toContain("Loading map");
    expect(html).toContain("Use my current location");
    expect(html).toContain("Nearest landmark");
  });
});
