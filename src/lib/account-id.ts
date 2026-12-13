/** Phone accounts sign in through a private placeholder address, so no SMS or e-mail verification is needed. */
const PHONE_DOMAIN = "@phone.plantsandpure.invalid";

export function normalisePhone(raw: string): string | null {
  const t = raw.replace(/[\s\-()]/g, "");
  if (/^0\d{9}$/.test(t)) return "233" + t.slice(1);
  if (/^\+?233\d{9}$/.test(t)) return t.replace("+", "");
  if (/^\+\d{8,15}$/.test(t)) return t.slice(1);
  return null;
}

export function loginEmail(id: string): string | null {
  const v = id.trim().toLowerCase();
  if (v.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : null;
  const p = normalisePhone(v);
  return p ? p + PHONE_DOMAIN : null;
}

/** What to show the person: their number or e-mail, never the placeholder. */
export const displayLogin = (email?: string | null) =>
  !email ? "" : email.endsWith(PHONE_DOMAIN) ? "+" + email.slice(0, -PHONE_DOMAIN.length) : email;
export const realEmail = (email?: string | null) => (!email || email.endsWith(PHONE_DOMAIN) ? "" : email);
