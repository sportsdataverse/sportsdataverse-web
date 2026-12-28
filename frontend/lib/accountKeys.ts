/**
 * `/account`'s calls to sdv-db for the signed-in owner, through the site proxy
 * (sdv-db#315): usage (`GET /v1/me/usage`), keys (`GET /v1/me/keys`), a new key
 * (`POST /v1/me/keys`), a revoke (`POST /v1/me/keys/{id}/revoke`) and the
 * subscription's status (`GET /v1/me/subscription`). No
 * next-auth import: test/accountKeys.test.ts loads this under node --test.
 */

import { SIGN_IN_AGAIN, notProved } from "./addressProof.ts";

/** sdv-db key ids (`sdv_…`); anything else never reaches a URL path. */
export const KEY_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** sdv-db `SelfMintRequest.note` */
export const MAX_NOTE = 500;

export const KEY_ENVIRONMENTS = ["development", "testing", "production"] as const;
export type KeyEnvironment = (typeof KEY_ENVIRONMENTS)[number];

export function canDesignate(usage: { owner?: string; tier?: string } | null, owner: string) {
  return usage?.owner === owner && ["pro", "scale", "team", "commercial"].includes(usage.tier ?? "");
}

/** `last_used`: the key's latest counted call (UTC ISO); null when none this deploy has seen. */
export type KeyMeta = { environment?: KeyEnvironment | null; key_id: string; disabled: boolean; created_at: string; note: string | null; scopes?: string[]; last_used?: string | null };

/** What the site may mint, rotate and revoke; a write/admin key is managed by an admin only (sdv-db answers 404). */
export function siteManaged(scopes: string[] | undefined): boolean {
  return (scopes ?? ["read"]).every((s) => s === "read" || s === "trigger");
}
export type Usage = {
  owner?: string;
  max_keys?: number;
  tier: string;
  metered: boolean;
  period: string;
  used: number;
  remaining?: number | null;
  quota: number | null;
  reset_at: string | null;
  rate_per_min: number | null;
  keys: { key_id: string; calls: number }[];
};

/** sdv-db `GET /v1/me/subscription`: the plan as the newest Stripe event left it. */
export type Subscription = {
  /** the account has a Stripe customer: the billing portal opens */
  billing: boolean;
  status: string | null;
  current_period_end: string | null;
  /** null: recorded before sdv-db kept it (unknown) */
  cancel_at_period_end: boolean | null;
  ends_at: string | null;
};

const STATUS_TEXT: Record<string, string> = {
  active: "Active",
  trialing: "Trial",
  past_due: "Payment overdue",
  unpaid: "Unpaid",
  incomplete: "Awaiting payment",
  paused: "Paused",
};

/** Statuses where the customer must act in billing; the plan line says what to do. */
const ACT: Record<string, string> = {
  past_due: "update your card in billing to keep the plan",
  unpaid: "pay the open invoice in billing to restore the plan",
  paused: "add a card in billing to resume the plan",
};

/** Card trouble: the plan line shows in the warning colour. */
export const URGENT = new Set(["past_due", "unpaid"]);

/**
 * One line for the plan box: the status, then when it renews or ends. Null with
 * no subscription, one that is over (the tier line already says free), or a
 * status this page doesn't know (better silent than wrong). Never says "renews"
 * unless sdv-db knows the plan is not cancelling (`cancel_at_period_end === false`).
 */
export function subscriptionLine(sub: Subscription | null, fmt: (iso: string) => string): string | null {
  if (!sub?.status || !Object.hasOwn(STATUS_TEXT, sub.status)) return null;
  const status = STATUS_TEXT[sub.status];
  const date = (iso: string | null) => (iso && !Number.isNaN(Date.parse(iso)) ? fmt(iso) : null);
  if (Object.hasOwn(ACT, sub.status)) return `${status}; ${ACT[sub.status]}.`;
  const cancelling = sub.ends_at !== null || sub.cancel_at_period_end === true;
  const ends = date(sub.ends_at ?? (sub.cancel_at_period_end ? sub.current_period_end : null));
  if (ends) return `${status}; ends on ${ends} (it will not renew).`;
  if (cancelling) return `${status}; it will not renew.`;
  const renews = sub.cancel_at_period_end === false && (sub.status === "active" || sub.status === "trialing");
  const next = renews ? date(sub.current_period_end) : null;
  if (!next) return `${status}.`;
  return sub.status === "trialing" ? `${status}; first charge on ${next}.` : `${status}; renews on ${next}.`;
}

/** One owner-scoped sdv-db call (ownerApi). */
export type OwnerSend = (method: "GET" | "POST", path: `/v1/me/${string}`, body?: unknown) => Promise<Response>;

/** sdv-db's `detail.error`, when a refusal carries one. */
export async function detailError(res: Response): Promise<unknown> {
  const out = (await res.clone().json().catch(() => null)) as { detail?: { error?: unknown } } | null;
  return out?.detail?.error;
}

/** What `/account` shows: the owner's usage and keys, or why it can't (with the plan's tier, when only the keys read failed). */
export async function loadAccount(
  send: OwnerSend,
  expectedOwner?: string,
): Promise<{ usage: Usage; keys: KeyMeta[]; budget?: unknown; subscription: Subscription | null } | { problem: "no-plan" | "not-proved" | "suspended" | "unavailable"; tier?: string }> {
  let tier: string | undefined;
  try {
    const u = await send("GET", "/v1/me/usage");
    if (!u.ok) {
      const error = u.status === 403 ? await detailError(u) : undefined;
      // an email: owner sdv-db never saw prove its address: sign in again (no retry)
      if (notProved(u.status, error)) return { problem: "not-proved" };
      if (error === "account_suspended") return { problem: "suspended" };
      return { problem: error === "no_self_serve_account" ? "no-plan" : "unavailable" };
    }
    const usage = (await u.json()) as Usage;
    if (expectedOwner !== undefined && usage.owner !== expectedOwner) return { problem: "unavailable" };
    tier = usage.tier;
    const [k, subscription] = await Promise.all([send("GET", "/v1/me/keys"), loadSubscription(send)]);
    if (!k.ok) return { problem: "unavailable", tier };
    const { keys, budget, owner } = (await k.json()) as { keys: KeyMeta[]; budget?: unknown; owner?: string };
    if (expectedOwner !== undefined && owner !== expectedOwner) return { problem: "unavailable", tier };
    return { usage, keys, subscription, ...(owner && owner === usage.owner && budget ? { budget } : {}) };
  } catch (e) {
    console.warn(`account load failed: ${(e as Error).message}`);
    return tier === undefined ? { problem: "unavailable" } : { problem: "unavailable", tier };
  }
}

/** The plan's status line is extra: an API without the route, or a failure, leaves it out. */
async function loadSubscription(send: OwnerSend): Promise<Subscription | null> {
  try {
    const r = await send("GET", "/v1/me/subscription");
    return r.ok ? ((await r.json()) as Subscription) : null;
  } catch {
    return null;
  }
}

export type KeysDeps = {
  /** `signupEnabled()` */
  enabled: boolean;
  owner: () => Promise<string | undefined>;
  /** A 429 to return, or null. */
  limited: (owner: string) => Promise<Response | null>;
  /** never creates an account: issue and revoke need one already */
  send: (owner: string, method: "GET" | "POST" | "PATCH" | "PUT", path: `/v1/me/${string}`, body?: unknown) => Promise<Response>;
};

const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status });
const TRY_LATER = "Keys can't be changed right now. Try again later.";

/**
 * `POST /api/account/keys` (`{note?}`: a new key, its token shown once),
 * `POST /api/account/keys/revoke` (`{key_id}`) and `POST /api/account/keys/rotate`
 * (`{key_id}`: a new token for the key, keeping its label and limits; the old one
 * stops working). Our own text, never sdv-db's.
 */
export async function keysPost(req: Request, action: "issue" | "revoke" | "rotate", deps: KeysDeps): Promise<Response> {
  if (!deps.enabled) return json(404, { ok: false, message: "Not found." });
  const owner = await deps.owner();
  if (!owner) return json(401, { ok: false, message: "Sign in to manage keys." });
  const limited = await deps.limited(owner);
  if (limited) return limited;
  const parsed: unknown = await req.json().catch(() => null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json(400, { ok: false, message: "Bad request." });
  const raw = parsed as Record<string, unknown>; // each field is type-checked below
  let res: Response;
  try {
    if (action === "issue") {
      const note = typeof raw.note === "string" ? raw.note.trim() : "";
      if ([...note].length > MAX_NOTE) return json(422, { ok: false, message: `Keep the label to ${MAX_NOTE} characters.` });
      res = await deps.send(owner, "POST", "/v1/me/keys", note ? { note } : {});
    } else {
      const id = typeof raw.key_id === "string" && KEY_ID.test(raw.key_id) ? raw.key_id : null;
      if (!id) return json(404, { ok: false, message: "No such key on this account." });
      res = await deps.send(owner, "POST", `/v1/me/keys/${id}/${action}`);
    }
  } catch (e) {
    console.warn(`account keys ${action} failed: ${(e as Error).message}`);
    return json(503, { ok: false, message: TRY_LATER });
  }
  if (res.ok) {
    const out = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (action === "revoke") return json(200, { ok: true });
    if (typeof out?.token !== "string" || typeof out.key_id !== "string") return json(503, { ok: false, message: TRY_LATER });
    const scopes = Array.isArray(out.scopes) && out.scopes.every((s) => typeof s === "string") ? out.scopes : ["read"];
    return json(200, { ok: true, key_id: out.key_id, owner: out.owner, token: out.token, note: out.note ?? null, scopes });
  }
  if (res.status === 409) return json(409, { ok: false, message: "Your plan's keys are all in use. Revoke one first." });
  // gone: the page drops the row (another tab revoked or rotated it). Only sdv-db's
  // own "no key ..." answer: a bare "Not Found" is a route it doesn't have yet.
  if (res.status === 404 && action !== "issue") {
    const detail = ((await res.clone().json().catch(() => null)) as { detail?: unknown } | null)?.detail;
    if (typeof detail === "string" && detail.startsWith("no key ")) return json(404, { ok: false, gone: true, message: "No such key on this account." });
  }
  if (res.status === 403) {
    const error = await detailError(res);
    if (error === "no_self_serve_account") return json(403, { ok: false, message: "This account has no self-serve plan." });
    if (error === "account_suspended") return json(403, { ok: false, message: "This account is suspended." });
    if (notProved(403, error)) return json(401, { ok: false, message: SIGN_IN_AGAIN });
  }
  if (res.status === 429) {
    const wait = res.headers.get("retry-after");
    return Response.json({ ok: false, message: "Too many changes at once. Try again later." }, { status: 429, headers: wait && /^\d+$/.test(wait) ? { "Retry-After": wait } : {} });
  }
  return json(503, { ok: false, message: TRY_LATER });
}
