/**
 * "Coming soon" page for the public domain while the shop is still being tested on its Netlify address.
 * Decided on the SERVER by the host name, so the real site is never sent to visitors of the domain.
 *
 *   COMING_SOON_HOSTS   unset      -> plantsandpure.com and www.plantsandpure.com show the page
 *                       a,b        -> exactly these host names show it
 *                       none / off -> nobody sees it (launch day: set this, then redeploy)
 * The Netlify address (and localhost) always shows the full website.
 */
const DEFAULT_HOSTS = ["plantsandpure.com", "www.plantsandpure.com"];

export function comingSoonApplies(request: Request): boolean {
  const setting = (process.env["COMING_SOON_HOSTS"] ?? "").trim().toLowerCase();
  if (setting === "none" || setting === "off") return false;
  const hosts = setting ? setting.split(",").map((h) => h.trim()).filter(Boolean) : DEFAULT_HOSTS;
  const raw = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  const host = (raw.split(",")[0] ?? "").trim().toLowerCase().replace(/:\d+$/, "");
  return hosts.includes(host);
}

const HAMPERS_URL = "https://plants-and-pure-hampers.netlify.app";
const PHONES = [
  { label: "+233 59 608 3867", tel: "+233596083867" },
  { label: "+233 20 875 6898", tel: "+233208756898" },
  { label: "+233 54 082 8149", tel: "+233540828149" },
];
const EMAIL = "plantsandpure@gmail.com";

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Plants &amp; Pure | Coming soon</title>
<style>
  :root { --bg:#f7f4ec; --ink:#1f3a2a; --muted:#5d6f63; --line:#d9d4c3; --leaf:#2f5d3f; }
  @media (prefers-color-scheme: dark) { :root { --bg:#10190f; --ink:#eef0e6; --muted:#a8b5a8; --line:#2c3a2c; --leaf:#8fc29a; } }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body { background: var(--bg); color: var(--ink); font: 17px/1.6 Georgia, "Times New Roman", serif; display: grid; place-items: center; padding: 28px 20px; }
  main { width: 100%; max-width: 560px; text-align: center; animation: rise .9s ease both; }
  .mark { font-size: 15px; letter-spacing: .32em; text-transform: uppercase; color: var(--leaf); }
  .leaf { display: block; margin: 20px auto 22px; width: 46px; height: 1px; background: var(--leaf); }
  h1 { font-size: clamp(30px, 7vw, 44px); line-height: 1.15; font-weight: 400; margin: 0 0 14px; }
  .tag { margin: 0 0 34px; color: var(--muted); font-style: italic; }
  .box { border-top: 1px solid var(--line); padding-top: 26px; margin-top: 8px; }
  .box p { margin: 0 0 14px; color: var(--muted); font-size: 16px; }
  a { color: inherit; }
  .go { display: inline-block; padding: 13px 26px; border-radius: 999px; background: var(--leaf); color: #fff; text-decoration: none; font: 600 15px/1 system-ui, sans-serif; letter-spacing: .02em; }
  @media (prefers-color-scheme: dark) { .go { color: #10190f; } }
  .go:hover, .go:focus-visible { filter: brightness(1.12); outline: 2px solid var(--leaf); outline-offset: 3px; }
  .call { margin-top: 30px; }
  .call a { display: block; padding: 4px 0; text-decoration: none; font-size: 18px; }
  .call a:hover { text-decoration: underline; }
  .mail { margin-top: 10px; font-size: 15px; }
  @keyframes rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { main { animation: none; } }
</style>
</head>
<body>
<main>
  <div class="mark">Plants &amp; Pure</div>
  <span class="leaf" aria-hidden="true"></span>
  <h1>We are preparing something beautiful for you</h1>
  <p class="tag">Healthy living on the go. We are coming soon.</p>
  <div class="box">
    <p>For now, you can check out our hampers:</p>
    <a class="go" href="${HAMPERS_URL}">Visit our hampers</a>
    <div class="call">
      <p>Or call us for anything you need:</p>
      ${PHONES.map((p) => `<a href="tel:${p.tel}">${p.label}</a>`).join("\n      ")}
      <div class="mail"><a href="mailto:${EMAIL}">${EMAIL}</a></div>
    </div>
  </div>
</main>
</body>
</html>`;

export function comingSoonResponse(request: Request): Response {
  const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
  if (request.method === "GET" || request.method === "HEAD") return new Response(request.method === "HEAD" ? null : html, { status: 200, headers });
  return new Response("Not available", { status: 503, headers: { "cache-control": "no-store" } });
}
