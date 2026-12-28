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
 * The buttons on /pricing and /account are components/site/BillingButton.tsx:
 * it POSTs `{tier, terms_version}` (checkout, from a form whose box agrees to the terms), `{flow: "plan"}` (the portal's plan picker) or
 * nothing (the portal home), and `billingNext` below says
 * where its answer sends the browser.
 */

import { NOT_PROVED, SIGN_IN_AGAIN, notProved } from "./addressProof.ts";
import { catalog, verifiedCatalog, scalePreview } from "./planCatalog.ts";
import { CHECKOUT_TIERS, type TierName } from "./tiers.ts";

/**
 * Which text of the Terms of Use, API terms and Privacy Policy a buyer agrees to: the latest effective date of the three
 * as YYYY-MM-DD, or a draft's date until they have one. sdv-db stores it on the Stripe session and subscription with the
 * time, so one version must always mean one text: a change to any of them needs a new version here (test/billing.test.ts
 * pins them together).
 * The box (BillingButton.tsx) only links the three. How disputes are settled is said in the terms alone (owner, 2026-12-26),
 * where it has to stand out: Section 14 opens with a notice.
 */
export const TERMS_VERSION = "draft-2026-12-28";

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
type Env = Record<string, string | undefined>;

function billingTarget(env: Env) {
  const url = new URL(env.SDV_DATA_API_URL ?? BASE);
  const host = url.hostname.replace(/\.+$/, "");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(host);
  if (url.username || url.password || !(url.protocol === "https:" || (local && url.protocol === "http:"))) {
    throw new Error("SDV_DATA_API_URL is not https or contains credentials");
  }
  if (scalePreview(env) && host === new URL(BASE).hostname) {
    throw new Error("Scale preview requires an isolated billing API");
  }
  return url;
}

/** A separate sales switch leaves existing customers able to manage billing. */
export function checkoutEnabled(env: Env = process.env): boolean {
  if (env.SDV_CHECKOUT_ENABLED !== "1" || env.SDV_SIGNUP_ENABLED === "0") return false;
  try {
    billingTarget(env);
    return true;
  } catch {
    return false;
  }
}

/** Recheck the offer on submit, including requests from a stale page. Never send identity on this read. */
async function offered(tier: string, env: Env, request: typeof fetch) {
  const res = await request(new URL("/v1/plans", billingTarget(env)), {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500),
  });
  if (!res.ok) return false;
  const plans = catalog(await res.json(), scalePreview(env));
  return verifiedCatalog(plans) && plans.some(plan => plan.name === tier);
}

/**
 * Call a billing route as `owner`, through the proxy key (the same key
 * `authApi` in lib/accountApi.ts sends; sdv-db refuses `X-SDV-Owner` next to a
 * bearer key). The owner comes from the session, never from request input.
 */
export async function billingApi(
  path: "/v1/billing/checkout-session" | "/v1/billing/portal-session" | "/v1/billing/portal-session?flow=plan",
  owner: string,
  body: Record<string, string> | undefined,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  const proxyKey = env.SDV_API_AUTH_PROXY_KEY;
  if (!proxyKey) throw new Error("SDV_API_AUTH_PROXY_KEY is not set");
  const url = new URL(path, billingTarget(env));
  return fetchImpl(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-SDV-Proxy-Key": proxyKey, "X-SDV-Owner": owner },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
    redirect: "error", // never resend the proxy key to wherever a redirect points
    signal: AbortSignal.timeout(15000),
  });
}

/** What a billing button posts: `{tier}` and the terms version shown for checkout, `{flow}` for the plan picker, else nothing. */
export function billingBody(tier?: TierName | "scale", flow?: "plan"): string | undefined {
  return tier ? JSON.stringify({ tier, terms_version: TERMS_VERSION }) : flow ? JSON.stringify({ flow }) : undefined;
}

/**
 * Whether to offer Stripe's plan picker: a live plan that renews. sdv-db
 * answers 409 `no_plan_to_change` without a paid plan, and Stripe refuses the
 * picker for a plan that is cancelling or has a change already scheduled
 * (`plan_change_unavailable`); those go through Manage billing.
 */
export function canChangePlan(
  sub: { status: string | null; cancel_at_period_end: boolean | null; ends_at: string | null } | null | undefined
): boolean {
  if (!sub || (sub.status !== "active" && sub.status !== "trialing")) return false;
  return sub.cancel_at_period_end === false && sub.ends_at === null;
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
  // sdv-db's preview: plans are not on sale before launch (SDV_API_PREVIEW_CHECKOUT_ENABLED)
  checkout_not_open: "Plans go on sale at launch.",
  address_not_proved: SIGN_IN_AGAIN,
  account_suspended: "This account is suspended; contact us.",
  // a free account, or a paid plan we set by hand (no Stripe customer)
  no_billing_account: "There's no card billing on this account; contact us to change the plan.",
  too_many: "Too many attempts; wait a few minutes and try again.",
  // the plan picker needs a live paid plan; Stripe refusing it leaves Manage billing working
  no_plan_to_change: "Your plan changed since this page loaded. Reload the page.",
  plan_change_unavailable: "This plan can't be changed here right now. Manage billing shows why.",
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
  // an email: owner sdv-db never saw prove its address: 401, so the button signs in again
  if (notProved(status, code)) return { status: 401, body: { success: false, error: NOT_PROVED, message: SIGN_IN_AGAIN } };
  const ours = status >= 500 || (code === null && status !== 429);
  const error = ours ? "unavailable" : (code ?? (status === 429 ? "too_many" : "refused"));
  const message = MESSAGES[error] ?? "This request was refused. Contact us if it keeps happening.";
  return { status: ours ? 503 : status, body: { success: false, error, message } };
}

/**
 * What a checkout or portal button does with `/api/billing/*`'s answer (null:
 * the request never got one): go to Stripe, go to a page of ours, or show a
 * message. A plan already on the account (409 `already_subscribed`) is changed
 * from /account; a lapsed session signs in again and comes back to `from`.
 */
export function billingNext(
  status: number | null,
  body: unknown,
  from: string
): { go: string } | { message: string } {
  const out = (body ?? {}) as { success?: unknown; url?: unknown; error?: unknown; message?: unknown };
  if (status === 200 && out.success === true && isStripeUrl(out.url)) return { go: out.url };
  if (status === 409 && out.error === "already_subscribed") return { go: "/account" };
  if (status === 401) {
    // sdv-db never saw this email: owner prove its address: say so on the sign-in page
    const why = out.error === NOT_PROVED ? "&error=not_proved" : "";
    return { go: `/signin?callbackUrl=${encodeURIComponent(from)}${why}` };
  }
  if (status === null || status >= 500) return { message: UNAVAILABLE };
  return { message: typeof out.message === "string" && out.message ? out.message : UNAVAILABLE };
}

export type BillingDeps = {
  /** the route limiter for `owner`: a ready 429, or null */
  limited: (owner: string) => Promise<Response | null>;
  signupOpen?: () => boolean;
  env?: Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  log?: (line: string) => void;
};

/**
 * The whole of `POST /api/billing/checkout` (`kind` "checkout", body `{tier, terms_version}`)
 * and `/api/billing/portal` (body `{flow: "plan"}` opens Stripe's plan picker,
 * which shows the new price and asks before charging), for the session `auth()`
 * returned. The owner is the session's; nothing but the plan, the terms version
 * or the flow is read from the body. No sale without agreement to today's terms.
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
    if (!isPlan(tier) && !(tier === "scale" && scalePreview(deps.env ?? process.env))) {
      return Response.json(
        { success: false, error: "bad_tier", message: "Choose plus, pro or team." },
        { status: 422 }
      );
    }
    if ((body as { terms_version?: unknown }).terms_version !== TERMS_VERSION) {
      return Response.json(
        {
          success: false,
          error: "terms_not_agreed",
          message: "Agree to the current terms to buy a plan. If you ticked the box, reload the page and try again.",
        },
        { status: 422 }
      );
    }
    send = { tier, terms_version: TERMS_VERSION };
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
  const planFlow = kind === "portal" && (body as { flow?: unknown } | null)?.flow === "plan";
  const path =
    kind === "checkout" ? "/v1/billing/checkout-session" : planFlow ? "/v1/billing/portal-session?flow=plan" : "/v1/billing/portal-session";
  let res: Response;
  try {
    const env = deps.env ?? process.env;
    if (send) {
      if (!checkoutEnabled(env) || deps.signupOpen?.() === false) {
        return Response.json({ success: false, error: "checkout_not_open", message: MESSAGES.checkout_not_open }, { status: 403 });
      }
      if (!(await offered(send.tier, env, deps.fetchImpl ?? fetch))) {
        return Response.json({ success: false, error: "unavailable", message: UNAVAILABLE }, { status: 503 });
      }
    }
    res = await billingApi(path, owner, send, deps.env, deps.fetchImpl);
  } catch {
    const reason = (deps.env ?? process.env).SDV_API_AUTH_PROXY_KEY ? "request failed" : "SDV_API_AUTH_PROXY_KEY is not set";
    log(`billing ${kind}: ${reason}`); // no proxy key, or the Data API unreachable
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
