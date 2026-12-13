export type Destination = { address: string; area: string; landmark: string; instructions?: string; lat: number; lng: number };

/** Names of invalid fields; empty means valid. Name and phone are checked by checkout. */
export function invalidDestinationFields(d: Destination): string[] {
  const bad: string[] = (["address", "area", "landmark"] as const).filter((k) => !d[k]?.trim() || d[k].length > 200);
  if ((d.instructions?.length ?? 0) > 500) bad.push("instructions");
  // Rough Ghana bounding box
  if (!(d.lat >= 4.5 && d.lat <= 11.2)) bad.push("lat");
  if (!(d.lng >= -3.3 && d.lng <= 1.3)) bad.push("lng");
  return bad;
}
