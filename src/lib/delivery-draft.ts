import { invalidDestinationFields, type Destination } from "./delivery";

/** What the form holds while the customer is still choosing. lat/lng are null until a pin is placed. */
export type DestinationDraft = {
  address: string;
  area: string;
  landmark: string;
  instructions: string;
  lat: number | null;
  lng: number | null;
};

export const EMPTY_DESTINATION: DestinationDraft = {
  address: "",
  area: "",
  landmark: "",
  instructions: "",
  lat: null,
  lng: null,
};

export type DestinationField = "address" | "area" | "landmark" | "instructions" | "pin";

const MESSAGES: Record<DestinationField, string> = {
  address: "Enter the house number and street, or describe the place",
  area: "Enter your digital address, or your area",
  landmark: "Enter a landmark the rider can ask for",
  instructions: "Please keep instructions under 500 characters",
  pin: "Place the pin on your delivery location in Ghana",
};

/** Validates a draft with the shared rules in delivery.ts. Returns the Destination, or the errors to show. */
export function checkDestination(
  d: DestinationDraft,
):
  | { ok: true; value: Destination }
  | { ok: false; errors: Partial<Record<DestinationField, string>> } {
  const value: Destination = {
    address: d.address.trim(),
    area: d.area.trim(),
    landmark: d.landmark.trim(),
    instructions: d.instructions.trim() || undefined,
    lat: d.lat ?? NaN,
    lng: d.lng ?? NaN,
  };
  const bad = invalidDestinationFields(value);
  if (bad.length === 0) return { ok: true, value };
  const errors: Partial<Record<DestinationField, string>> = {};
  for (const f of bad) {
    const key: DestinationField = f === "lat" || f === "lng" ? "pin" : (f as DestinationField);
    errors[key] = MESSAGES[key];
  }
  return { ok: false, errors };
}

const fmt = (n: number) => n.toFixed(6);

/**
 * Interim bridge until the quote-based checkout RPC exists: the current RPC only takes one address string and
 * one notes string, so the validated destination is written into them. The pin is included so staff and riders
 * never lose it. Returns an error when the text would not fit the checkout limits (500 characters each).
 */
export function composeDeliveryText(
  d: Destination,
  orderNotes: string,
):
  | { ok: true; address: string; notes: string | undefined }
  | { ok: false; errors: Partial<Record<DestinationField, string>> } {
  const address = `${d.address}, ${d.area}. Landmark: ${d.landmark}. Pin: ${fmt(d.lat)},${fmt(d.lng)}`;
  const parts = [d.instructions ? `Rider instructions: ${d.instructions}` : "", orderNotes.trim()].filter(Boolean);
  const notes = parts.join("\n");
  const errors: Partial<Record<DestinationField, string>> = {};
  if (address.length > 500) errors.address = "Please shorten the address, area and landmark";
  if (notes.length > 500) errors.instructions = "Rider instructions and order notes are too long together";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, address, notes: notes || undefined };
}
