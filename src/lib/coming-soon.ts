/**
 * "Coming soon" page for the public domain while the shop is still being tested on its Netlify address.
 * Decided on the SERVER by the host name, so the real site is never sent to visitors of the domain.
 *
 *   plantsandpure.com, www.plantsandpure.com  -> the page, with NO way past it
 *   localhost / 127.0.0.1 (your computer)     -> the same page PLUS a "skip to the real site" button
 *   the Netlify address                       -> always the full website
 *
 *   COMING_SOON_HOSTS   unset      -> the two domain names above show the page
 *                       a,b        -> exactly these host names show it
 *                       none / off -> nobody sees it, localhost included (launch day: set this, then redeploy)
 * Skip on localhost: /?preview=skip   Back to the coming-soon page: /?preview=reset  (a cookie lasting one day)
 */
const DEFAULT_HOSTS = ["plantsandpure.com", "www.plantsandpure.com"];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const COOKIE = "pp_preview";

const bareHost = (v: string) => (v.split(",")[0] ?? "").trim().toLowerCase().replace(/:\d+$/, "");

/** "Local" means the request URL itself says localhost AND we are not running on Netlify. Headers are never trusted for this. */
function isLocalPreview(request: Request): boolean {
  const netlifyDev = process.env["NETLIFY_DEV"] === "true"; // `netlify dev` on your own computer
  if (!netlifyDev && (process.env["NETLIFY"] || process.env["AWS_LAMBDA_FUNCTION_NAME"] || process.env["AWS_EXECUTION_ENV"])) return false;
  try {
    return LOCAL_HOSTS.has(new URL(request.url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function listedHost(request: Request): boolean {
  const setting = (process.env["COMING_SOON_HOSTS"] ?? "").trim().toLowerCase();
  const hosts = setting ? setting.split(",").map((h) => h.trim()).filter(Boolean) : DEFAULT_HOSTS;
  // Any signal naming a listed host is enough: a visitor can fake one header, but not all of them.
  let urlHost = "";
  try {
    urlHost = new URL(request.url).host;
  } catch {
    /* ignore */
  }
  return [urlHost, request.headers.get("host") ?? "", request.headers.get("x-forwarded-host") ?? ""].some((v) => v && hosts.includes(bareHost(v)));
}

const HAMPERS_URL = "https://plants-and-pure-hampers.netlify.app";
const PHONES = [
  { label: "+233 59 608 3867", tel: "+233596083867" },
  { label: "+233 20 875 6898", tel: "+233208756898" },
  { label: "+233 54 082 8149", tel: "+233540828149" },
];
const EMAIL = "plantsandpure@gmail.com";

const TICKER = ["Spices", "Herbs", "Natural Oils", "Gift Hampers", "Cereals", "Healthy living on the go"];
const ticker = [...TICKER, ...TICKER].map((t) => `<span>${t}</span>`).join("");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#bc0203">
<title>Plants &amp; Pure | Something beautiful is coming</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700&family=Playfair+Display:ital,wght@0,500;1,500&display=swap" rel="stylesheet">
<style>
  :root { --red:#bc0203; --deep:#8c0102; --cream:#f5f4f4; --ink:#fff; --serif:"Playfair Display","Iowan Old Style",Georgia,serif; --sans:"Manrope",system-ui,-apple-system,"Segoe UI",sans-serif; }
  * { box-sizing: border-box; }
  html { background: var(--deep); }
  body { margin: 0; min-height: 100vh; min-height: 100svh; color: var(--ink); font: 400 16px/1.6 var(--sans); overflow-x: hidden;
    background: radial-gradient(120% 70% at 50% -10%, #e0161a 0%, var(--red) 38%, var(--deep) 100%); position: relative; }
  /* soft rings and drifting dust: a quiet sense of something growing */
  body::before, body::after { content: ""; position: fixed; border-radius: 50%; border: 1px solid rgba(255,255,255,.12); pointer-events: none; }
  body::before { width: 120vmax; height: 120vmax; left: 50%; top: 62%; transform: translate(-50%,-50%); box-shadow: 0 0 0 9vmax rgba(255,255,255,.02), 0 0 0 20vmax rgba(255,255,255,.02); }
  body::after { width: 54vmax; height: 54vmax; left: 50%; top: 62%; transform: translate(-50%,-50%); animation: breathe 7s ease-in-out infinite; }
  .dust i { position: fixed; width: 5px; height: 5px; border-radius: 50%; background: rgba(255,255,255,.5); animation: drift 14s linear infinite; pointer-events: none; }
  .dust i:nth-child(1){left:12%;top:105%;animation-delay:0s}.dust i:nth-child(2){left:30%;top:105%;animation-delay:4s;width:3px;height:3px}
  .dust i:nth-child(3){left:55%;top:105%;animation-delay:8s}.dust i:nth-child(4){left:74%;top:105%;animation-delay:2s;width:3px;height:3px}
  .dust i:nth-child(5){left:90%;top:105%;animation-delay:6s}
  main { position: relative; z-index: 1; width: 100%; max-width: 980px; margin: 0 auto; padding: max(22px, env(safe-area-inset-top)) 22px max(26px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; align-items: center; text-align: center; }
  .brand { margin-top: 6px; font: 700 13px/1 var(--sans); letter-spacing: .42em; text-transform: uppercase; padding-left: .42em; }
  .pill { margin-top: 18px; display: inline-flex; align-items: center; gap: 9px; padding: 8px 16px; border-radius: 999px; background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.28); font: 600 12px/1 var(--sans); letter-spacing: .14em; text-transform: uppercase; backdrop-filter: blur(6px); }
  .pill b { width: 8px; height: 8px; border-radius: 50%; background: #fff; animation: pulse 1.8s ease-out infinite; }
  h1 { margin: 26px 0 0; font: 500 clamp(40px, 11.5vw, 84px)/1.04 var(--serif); letter-spacing: -.01em; text-wrap: balance; }
  h1 em { font-style: italic; }
  .lead { margin: 20px auto 0; max-width: 34ch; font-size: clamp(16px, 4.2vw, 19px); color: rgba(255,255,255,.88); }
  .band { width: 100vw; margin: 34px 0 6px; background: var(--cream); color: var(--red); overflow: hidden; transform: rotate(-1.6deg); box-shadow: 0 10px 30px rgba(0,0,0,.25); }
  .band div { display: flex; width: max-content; padding: 13px 0; animation: slide 26s linear infinite; }
  .band span { font: 700 13px/1 var(--sans); letter-spacing: .26em; text-transform: uppercase; padding: 0 22px; white-space: nowrap; }
  .band span::after { content: "\\2726"; margin-left: 44px; opacity: .7; }
  .eyebrow { margin: 34px 0 14px; font: 600 12px/1 var(--sans); letter-spacing: .22em; text-transform: uppercase; color: rgba(255,255,255,.75); }
  .grid { width: 100%; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
  .card { text-align: left; padding: 18px 16px 16px; border-radius: 20px; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.22); backdrop-filter: blur(8px); text-decoration: none; color: inherit; display: block; transition: transform .25s, background .25s; }
  .card svg { display: block; margin-bottom: 14px; }
  .card h2 { margin: 0; font: 500 21px/1.15 var(--serif); }
  .card p { margin: 6px 0 12px; font-size: 13.5px; line-height: 1.45; color: rgba(255,255,255,.82); }
  .tag { display: inline-block; font: 700 10.5px/1 var(--sans); letter-spacing: .14em; text-transform: uppercase; padding: 6px 10px; border-radius: 999px; border: 1px solid rgba(255,255,255,.4); }
  .card.live { background: var(--cream); color: var(--red); border-color: var(--cream); }
  .card.live p { color: #5a4a4a; }
  .card.live .tag { background: var(--red); color: #fff; border-color: var(--red); }
  .card.live:hover, .card.live:focus-visible { transform: translateY(-3px); outline: 3px solid rgba(255,255,255,.55); outline-offset: 2px; }
  .cta { margin-top: 30px; display: inline-flex; align-items: center; gap: 10px; padding: 17px 30px; border-radius: 999px; background: #fff; color: var(--red); text-decoration: none; font: 700 15px/1 var(--sans); letter-spacing: .03em; box-shadow: 0 14px 34px rgba(0,0,0,.28); transition: transform .25s; }
  .cta:hover, .cta:focus-visible { transform: translateY(-2px); outline: 3px solid rgba(255,255,255,.6); outline-offset: 3px; }
  .help { margin-top: 40px; padding-top: 26px; border-top: 1px solid rgba(255,255,255,.22); width: 100%; }
  .help p { margin: 0 0 14px; font-size: 14.5px; color: rgba(255,255,255,.85); }
  .calls { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
  .calls a { padding: 12px 18px; border-radius: 999px; border: 1px solid rgba(255,255,255,.4); color: #fff; text-decoration: none; font: 600 15px/1 var(--sans); background: rgba(255,255,255,.08); }
  .calls a:hover, .calls a:focus-visible { background: #fff; color: var(--red); }
  .mail { display: inline-block; margin-top: 16px; color: rgba(255,255,255,.9); font-size: 14px; }
  .foot { margin-top: 28px; font-size: 12px; letter-spacing: .08em; color: rgba(255,255,255,.6); }
  .local { margin-top: 22px; padding: 14px 16px; border-radius: 16px; border: 1px dashed rgba(255,255,255,.6); font-size: 13px; color: rgba(255,255,255,.9); }
  .local a { display: inline-block; margin-top: 8px; padding: 11px 18px; border-radius: 999px; background: #fff; color: var(--red); font: 700 13px/1 var(--sans); text-decoration: none; }
  .reveal > * { opacity: 0; animation: up .9s cubic-bezier(.2,.7,.2,1) forwards; }
  .reveal > *:nth-child(2){animation-delay:.12s}.reveal > *:nth-child(3){animation-delay:.24s}.reveal > *:nth-child(4){animation-delay:.36s}
  .reveal > *:nth-child(5){animation-delay:.48s}.reveal > *:nth-child(6){animation-delay:.6s}.reveal > *:nth-child(7){animation-delay:.72s}.reveal > *:nth-child(8){animation-delay:.84s}
  @media (min-width: 760px) { .grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } .card { padding: 24px 20px 20px; } .band { transform: rotate(-1deg); } }
  @keyframes up { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: none; } }
  @keyframes slide { to { transform: translateX(-50%); } }
  @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(255,255,255,.7); } 100% { box-shadow: 0 0 0 11px rgba(255,255,255,0); } }
  @keyframes breathe { 0%,100% { transform: translate(-50%,-50%) scale(1); } 50% { transform: translate(-50%,-50%) scale(1.06); } }
  @keyframes drift { 0% { transform: translateY(0); opacity: 0; } 12% { opacity: 1; } 100% { transform: translateY(-115vh); opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; } .reveal > * { opacity: 1; } .band div { animation: none; } }
</style>
</head>
<body>
<div class="dust" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
<main class="reveal">
  <div class="brand">Plants &amp; Pure</div>
  <div class="pill"><b></b>Opening soon</div>
  <h1>Something beautiful is <em>growing</em></h1>
  <p class="lead">Pure, natural spices, herbs and oils, for healthy living on the go. Our new online shop is almost ready.</p>
  <div class="band" aria-hidden="true"><div>${ticker}</div></div>
  <div class="eyebrow">A little preview of what's coming</div>
  <div class="grid">
    <div class="card">__SPICE__<h2>Spices</h2><p>Warm, aromatic and carefully selected.</p><span class="tag">Coming soon</span></div>
    <div class="card">__HERB__<h2>Herbs</h2><p>Sun-kissed, packed to keep their character.</p><span class="tag">Coming soon</span></div>
    <div class="card">__OIL__<h2>Natural Oils</h2><p>Pure and versatile, for kitchen and skin.</p><span class="tag">Coming soon</span></div>
    <a class="card live" href="${HAMPERS_URL}">__GIFT__<h2>Gift Hampers</h2><p>Beautifully put together. Open now.</p><span class="tag">Available now</span></a>
  </div>
  <a class="cta" href="${HAMPERS_URL}">Shop our hampers <span aria-hidden="true">&rarr;</span></a>
  <div class="help">
    <p>Need anything in the meantime? Call us:</p>
    <div class="calls">${PHONES.map((p) => `<a href="tel:${p.tel}">${p.label}</a>`).join("")}</div>
    <a class="mail" href="mailto:${EMAIL}">${EMAIL}</a>
  </div>
  <div class="foot">&copy; Plants &amp; Pure &middot; Healthy living on the go</div>
__LOCAL__
</main>
</body>
</html>`
  .replace("__SPICE__", `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M12 2v20M2 12h20M5 5l14 14M19 5L5 19"/></svg>`).replace("__HERB__", `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14zM5 19l8-8"/></svg>`).replace("__OIL__", `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>`).replace("__GIFT__", `<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="18" height="12" rx="1.5"/><path d="M12 9v12M3 14h18M12 9C9 9 7 7.5 8 6s4 0 4 3c0-3 3-4.5 4-3s-1 3-4 3"/></svg>`);

const LOCAL_BLOCK = `<div class="local">Local preview only. Visitors on the live domain never see this button.<br><a href="/?preview=skip">Skip to the real website</a></div>`;

/** Returns the page (or a redirect) when this request must be held back, or null to let the real site answer. */
export function comingSoonGate(request: Request): Response | null {
  const setting = (process.env["COMING_SOON_HOSTS"] ?? "").trim().toLowerCase();
  if (setting === "none" || setting === "off") return null;
  const local = isLocalPreview(request);
  if (!local && !listedHost(request)) return null;

  const url = new URL(request.url);
  const method = request.method;
  const cookies = request.headers.get("cookie") ?? "";
  if (local && (method === "GET" || method === "HEAD")) {
    const action = url.searchParams.get("preview");
    if (action === "skip" || action === "reset") {
      url.searchParams.delete("preview");
      return new Response(null, {
        status: 302,
        headers: { location: url.pathname + url.search, "cache-control": "no-store", "set-cookie": `${COOKIE}=${action === "skip" ? "1" : ""}; Path=/; SameSite=Lax; Max-Age=${action === "skip" ? 86400 : 0}` },
      });
    }
    if (new RegExp(`(?:^|;\\s*)${COOKIE}=1(?:;|$)`).test(cookies)) return null; // you chose to look at the real site
  } else if (local) {
    return null; // forms and API calls from the real site while previewing
  }

  const headers = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" };
  if (method === "GET" || method === "HEAD") {
    const body = html.replace("__LOCAL__", local ? LOCAL_BLOCK : "");
    return new Response(method === "HEAD" ? null : body, { status: 200, headers });
  }
  return new Response("Not available", { status: 503, headers: { "cache-control": "no-store" } });
}
