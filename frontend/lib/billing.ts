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
 * No next-auth import: test/billing.test.ts loads this under node --test, and
 * the routes are thin wrappers around `billingPost`, which it tests whole.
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
 *   else show(out.message); // 401: sign in first; 409: already on a plan, use the portal;
 *                           // 429: wait (Retry-After); the message is always fit to show
 *
 * The portal is the same with `/api/billing/portal` and no body.
 */

import { CHECKOUT_TIERS, type TierName } from "./tiers.ts";

export function isPlan(value: unknown): value is TierName {
  return typeof value === "string" && (CHECKOUT_TIERS as readonly string[]).includes(value);
}

/**
 * The Data API owner a session buys for: `session.owner` (customer sign-in sets
 * `email:<address>`, GitHub `gh:<login>`), else `gh:<login>` from a GitHub session
 * that predates it. Never from request input. A GitHub owner is lowercased:
 * sdv-db accepts only lowercase `gh:` owners, and GitHub logins keep their case.
 */
export function billingOwner(session: { owner?: unknown; login?: unknown } | null): string | null {
  let owner: string | null = null;
  if (typeof session?.owner === "string" && session.owner) owner = session.owner;
  else if (typeof session?.login === "string" && session.login) owner = `gh:${session.login}`;
  return owner?.startsWith("gh:") ? owner.toLowerCase() : owner;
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
 * Call a billing route as `owner`, through the proxy key (the same key
 * `authApi` in lib/accountApi.ts sends; sdv-db refuses `X-SDV-Owner` next to a
 * bearer key). The owner comes from the session, never from request input.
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
    redirect: "error", // never resend the proxy key to wherever a redirect points
    signal: AbortSignal.timeout(15000),
  });
}

export type BillingReply = {
  status: number;
  body: { success: true; url: string } | { success: false; error: string; message: string };
};

const UNAVAILABLE = "Billing is unavailable; try again later.";

const MESSAGES: Record<string, string> = {
  already_subscribed: "You already have a plan. Change or cancel it from your account page.",
  checkout_in_progress: "A checkout is already starting; try again in a moment.",
  not_billable: "This account's plan is managed by SportsDataverse; contact us to change it.",
  no_self_serve_account: "This account can't buy a plan on the website; contact us.",
  no_billing_account: "You don't have a paid plan yet.",
  too_many: "Too many attempts; wait a few minutes and try again.",
  unavailable: UNAVAILABLE,
};

/**
 * Map the Data API's answer to what the browser gets: the Stripe URL, or an
 * error code and a message fit to show. Upstream detail text is not passed on
 * (it can name internal state). An answer without an error code (a refused
 * proxy key, the proxy switched off, a route sdv-db doesn't have yet, a 422) is
 * the site's fault, as is a 5xx: those become a 503 "try again". A coded refusal
 * keeps its status, and one the buyer can't fix by retrying never says "try again".
 */
export function billingReply(status: number, upstream: unknown): BillingReply {
  const data = (upstream ?? {}) as { url?: unknown; detail?: unknown };
  if (status >= 200 && status < 300) {
    if (isStripeUrl(data.url)) return { status: 200, body: { success: true, url: data.url } };
    return { status: 502, body: { success: false, error: "bad_upstream", message: UNAVAILABLE } };
  }
  const detail = data.detail as { error?: unknown } | string | undefined;
  const code = typeof detail === "object" && typeof detail?.error === "string" ? detail.error : null;
  // a 429 without a code is still the buyer's limit (sdv-db's own wording)
  const ours = status >= 500 || (code === null && status !== 429);
  const error = ours ? "unavailable" : (code ?? (status === 429 ? "too_many" : "refused"));
  const message = MESSAGES[error] ?? "This request was refused. Contact us if it keeps happening.";
  return { status: ours ? 503 : status, body: { success: false, error, message } };
}

export type BillingDeps = {
  /** the route limiter for `owner`: a ready 429, or null */
  limited: (owner: string) => Promise<Response | null>;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  log?: (line: string) => void;
};

/**
 * The whole of `POST /api/billing/checkout` (`kind` "checkout", body `{tier}`)
 * and `/api/billing/portal`, for the session `auth()` returned. The owner is the
 * session's; nothing but the plan is read from the body.
 */
export async function billingPost(
  kind: "checkout" | "portal",
  session: { owner?: unknown; login?: unknown } | null,
  body: unknown,
  deps: BillingDeps
): Promise<Response> {
  const owner = billingOwner(session);
  if (!owner) {
    const message = kind === "checkout" ? "Sign in to buy a plan." : "Sign in to manage your plan.";
    return Response.json({ success: false, error: "signed_out", message }, { status: 401 });
  }
  let send: Record<string, string> | undefined;
  if (kind === "checkout") {
    const tier = (body as { tier?: unknown } | null)?.tier;
    if (!isPlan(tier)) {
      return Response.json(
        { success: false, error: "bad_tier", message: "Choose plus, pro or team." },
        { status: 422 }
      );
    }
    send = { tier };
  }
  const limited = await deps.limited(owner);
  if (limited) {
    const wait = limited.headers.get("retry-after");
    return Response.json(
      { success: false, error: "too_many", message: MESSAGES.too_many },
      { status: 429, headers: wait ? { "Retry-After": wait } : undefined }
    );
  }
  const log = deps.log ?? console.error;
  const path = kind === "checkout" ? "/v1/billing/checkout-session" : "/v1/billing/portal-session";
  let res: Response;
  try {
    res = await billingApi(path, owner, send, deps.env, deps.fetchImpl);
  } catch (e) {
    log(`billing ${kind}: ${(e as Error).message}`); // no proxy key, or the Data API unreachable
    return Response.json({ success: false, error: "unavailable", message: UNAVAILABLE }, { status: 503 });
  }
  const json = (await res.json().catch(() => null)) as { detail?: unknown } | null;
  const out = billingReply(res.status, json);
  // the status, never the body: enough to spot a rotated key or a down API. A
  // 429's plain-text detail is sdv-db's fixed wording (which limit was hit).
  if (out.status >= 500 || [403, 422, 429].includes(res.status)) {
    const why = res.status === 429 && typeof json?.detail === "string" ? `: ${json.detail.slice(0, 120)}` : "";
    log(`billing ${kind}: Data API answered ${res.status}${why}`);
  }
  const wait = res.headers.get("retry-after");
  const headers = out.status === 429 && wait && /^\d+$/.test(wait) ? { "Retry-After": wait } : undefined;
  return Response.json(out.body, { status: out.status, headers });
}
