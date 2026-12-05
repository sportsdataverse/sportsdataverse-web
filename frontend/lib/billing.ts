/**
 * Paid-plan checkout and the billing portal, for the signed-in account.
 *
 * The site never holds a Stripe key: `/api/billing/checkout` and
 * `/api/billing/portal` call the Data API (`POST /v1/billing/checkout-session`,
 * `/v1/billing/portal-session`) server to server through sdv-db's proxy
 * dependency (`X-SDV-Proxy-Key: $SDV_API_AUTH_PROXY_KEY` + `X-SDV-Owner`, sdv-db
 * #315), naming the session's own owner, and hand the browser the Stripe URL to
 * go to. Stripe sends the buyer back to `/billing/success` or `/billing/cancel`,
 * and the portal back to `/account`.
 *
 * No next-auth import: test/billing.test.ts loads this under node --test.
 *
 * Wiring a button (the /pricing and /account pages):
 *
 *   const res = await fetch("/api/billing/checkout", {
 *     method: "POST",
 *     headers: { "Content-Type": "application/json" },
 *     body: JSON.stringify({ tier: "pro" }),
 *   });
 *   const out = await res.json();
 *   if (out.success) window.location.assign(out.url);
 *   else show(out.message); // 401: sign in first; 409: already on a plan, use the portal
 *
 * The portal is the same with `/api/billing/portal` and no body.
 */

export const PLANS = ["plus", "pro", "team"] as const;
export type Plan = (typeof PLANS)[number];

export function isPlan(value: unknown): value is Plan {
  return typeof value === "string" && (PLANS as readonly string[]).includes(value);
}

/**
 * The Data API owner a session buys for: `session.owner` (customer sign-in sets
 * `email:<address>`, GitHub `gh:<login>`), else `gh:<login>` from a GitHub session
 * that predates it. Never from request input.
 */
export function billingOwner(session: { owner?: unknown; login?: unknown } | null): string | null {
  if (typeof session?.owner === "string" && session.owner) return session.owner;
  if (typeof session?.login === "string" && session.login) return `gh:${session.login}`;
  return null;
}

/** Only ever send the browser to Stripe's own pages. */
export function isStripeUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && (u.hostname === "stripe.com" || u.hostname.endsWith(".stripe.com"));
  } catch {
    return false;
  }
}

const BASE = "https://data.sportsdataverse.org";

/**
 * Call a billing route as `owner`, through the proxy key (the same header pair as
 * `authApi` in lib/accountApi.ts; sdv-db refuses `X-SDV-Owner` next to a bearer
 * key). The owner comes from the session, never from request input.
 */
export async function billingApi(
  path: "/v1/billing/checkout-session" | "/v1/billing/portal-session",
  owner: string,
  body: Record<string, string> | undefined,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const proxyKey = env.SDV_API_AUTH_PROXY_KEY;
  if (!proxyKey) throw new Error("SDV_API_AUTH_PROXY_KEY is not set");
  const url = new URL(path, env.SDV_DATA_API_URL ?? BASE);
  // the proxy key goes in this request: never over plain http, but a local mock is fine
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("SDV_DATA_API_URL is not https");
  }
  return fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-SDV-Proxy-Key": proxyKey, "X-SDV-Owner": owner },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
}

export type BillingReply = {
  status: number;
  body: { success: true; url: string } | { success: false; error: string; message: string };
};

const MESSAGES: Record<string, string> = {
  already_subscribed: "You already have a plan. Change or cancel it from your account page.",
  not_billable: "This account's plan is managed by SportsDataverse; contact us to change it.",
  no_billing_account: "You don't have a paid plan yet.",
};

/**
 * Map the Data API's answer to what the browser gets: the Stripe URL, or an
 * error code and a message fit to show. Upstream detail text is not passed on
 * (it can name internal state); 5xx become a generic "try again".
 */
export function billingReply(status: number, upstream: unknown): BillingReply {
  const data = (upstream ?? {}) as { url?: unknown; detail?: unknown };
  if (status >= 200 && status < 300) {
    if (isStripeUrl(data.url)) return { status: 200, body: { success: true, url: data.url } };
    return { status: 502, body: { success: false, error: "bad_upstream", message: "Billing is unavailable; try again later." } };
  }
  // A 401 upstream means the site's proxy key was refused: our fault, not the buyer's.
  const ours = status >= 500 || status === 401;
  const detail = data.detail as { error?: unknown } | undefined;
  const error = typeof detail?.error === "string" ? detail.error : ours ? "unavailable" : "refused";
  const message = MESSAGES[error] ?? "Billing is unavailable; try again later.";
  return { status: ours ? 503 : status, body: { success: false, error, message } };
}
