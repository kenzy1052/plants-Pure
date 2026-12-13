import { describe, expect, it } from "vitest";
import { checkDestination, composeDeliveryText, EMPTY_DESTINATION } from "@/lib/delivery-draft";

const draft = { ...EMPTY_DESTINATION, address: "12 Palm St", area: "Osu", landmark: "Near Total", instructions: "Call on arrival", lat: 5.556, lng: -0.187 };

function valid() {
  const c = checkDestination(draft);
  if (!c.ok) throw new Error("fixture invalid");
  return c.value;
}

describe("composeDeliveryText", () => {
  it("puts address, area, landmark and the pin into the address; instructions go first in notes", () => {
    const t = composeDeliveryText(valid(), "Leave with guard");
    expect(t).toEqual({
      ok: true,
      address: "12 Palm St, Osu. Landmark: Near Total. Pin: 5.556000,-0.187000",
      notes: "Rider instructions: Call on arrival\nLeave with guard",
    });
  });

  it("returns undefined notes when there are none", () => {
    const t = composeDeliveryText({ ...valid(), instructions: undefined }, "  ");
    expect(t).toMatchObject({ ok: true, notes: undefined });
  });

  it("refuses text that would exceed the 500-character checkout limits", () => {
    const long = { ...valid(), address: "a".repeat(200), area: "b".repeat(200), landmark: "c".repeat(200) };
    expect(composeDeliveryText(long, "")).toMatchObject({ ok: false, errors: { address: expect.any(String) } });
    expect(composeDeliveryText({ ...valid(), instructions: "i".repeat(400) }, "n".repeat(200))).toMatchObject({ ok: false, errors: { instructions: expect.any(String) } });
  });

  it("is only reachable with a pin: a draft without one fails checkDestination", () => {
    expect(checkDestination({ ...draft, lat: null, lng: null })).toMatchObject({ ok: false, errors: { pin: expect.any(String) } });
  });
});
