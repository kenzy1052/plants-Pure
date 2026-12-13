/** Tiny per-instance rate limit with no imports, so it loads in any server build. Blunts abuse only. */
const hits = new Map<string, { count: number; resetAt: number }>();

export function allow(req: Request, name: string, max: number, windowMs: number): boolean {
  const ip = req.headers.get("x-nf-client-connection-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const key = `${name}:${ip}`;
  let h = hits.get(key);
  if (!h || h.resetAt <= now) hits.set(key, (h = { count: 0, resetAt: now + windowMs }));
  return ++h.count <= max;
}
