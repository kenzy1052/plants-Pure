/**
 * Netlify Scheduled Function: runs every minute on the PUBLISHED (production) deploy.
 * It only knocks on the app's own authenticated endpoint; all payment logic lives in the app
 * (src/lib/server/payment-lifecycle.server.ts), so there is one implementation, not two.
 *
 * Needs these Netlify environment variables (scope: Functions):
 *   APP_URL                    e.g. https://www.plantsandpure.com
 *   PAYMENT_RECONCILE_SECRET   the same long random value the app checks
 */
export default async () => {
  const base = (process.env["APP_URL"] || process.env["URL"] || "").replace(/\/+$/, "");
  const secret = process.env["PAYMENT_RECONCILE_SECRET"] || "";
  if (!base || secret.length < 24) {
    console.error(JSON.stringify({ evt: "payments.reconcile_job_misconfigured", hasBase: Boolean(base), hasSecret: secret.length >= 24 }));
    return;
  }
  try {
    const res = await fetch(`${base}/api/public/payments/reconcile`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(25_000),
    });
    console.log(JSON.stringify({ evt: "payments.reconcile_job", status: res.status, body: (await res.text()).slice(0, 500) }));
  } catch (err) {
    console.error(JSON.stringify({ evt: "payments.reconcile_job_failed", err: err instanceof Error ? err.message : String(err) }));
  }
};

export const config = { schedule: "* * * * *" };
