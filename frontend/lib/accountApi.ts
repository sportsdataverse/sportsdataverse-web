/**
 * Server-side client for sdv-db's email + password account routes (`/v1/auth/*`,
 * sdv-db docs/api-tiers.md "Email + password accounts"). Those routes take no
 * bearer key; the web app calls them server to server and names the browser in
 * `X-SDV-Client-IP`, proven by `X-SDV-Proxy-Key: $SDV_API_AUTH_PROXY_KEY`, so
 * sdv-db throttles per visitor instead of putting every visitor in one bucket.
 *
 * No next-auth import: test/accountApi.test.ts loads this under node --test.
 */

import { normalizeEmail } from "./accountEmail.ts";

const BASE = process.env.SDV_DATA_API_URL ?? "https://data.sportsdataverse.org";

type Env = Record<string, string | undefined>;

/** How long the site trusts its last answer from the Data API about signup. */
export const SIGNUP_FLAG_TTL_MS = 60_000;

// On globalThis, not in module scope: instrumentation.ts and the page and route
// bundles can each hold their own copy of this module. `known`: the API has
// answered at least once (an instance that never heard back is unknown, not off).
const flag = globalThis as { __sdvSignup?: { on: boolean; known: boolean; at: number } };

/** No answer: keep the last one. 408/429 and 5xx are the API (or a proxy) not answering. */
class NoAnswer extends Error {}

/**
 * Ask the Data API whether customer accounts are on: `GET /v1/auth/status`
 * answers `{"signup_enabled": true}` when sdv-db's `SDV_API_SIGNUP_ENABLED=1`.
 * Any other answer (`false`, a 4xx such as an sdv-db without the route, a body
 * that isn't that JSON) is off. No answer (5xx, 408, 429, a timeout, a network
 * error, a body that fails to arrive) keeps the last one, off and unknown if
 * there is none: a restarting API must not end every customer's session (the
 * lib/auth.ts jwt callback ends them only on a known off). `SDV_SIGNUP_ENABLED=0`
 * skips the call. Stores the result for `signupEnabled()`; instrumentation.ts
 * awaits this once per server instance, before the first request.
 */
export async function refreshSignupFlag(env: Env = process.env, fetchImpl: typeof fetch = fetch, now = Date.now()): Promise<boolean> {
  let next: { on: boolean; known: boolean };
  if (env.SDV_SIGNUP_ENABLED === "0") {
    next = { on: false, known: true };
  } else {
    try {
      const res = await fetchImpl(new URL("/v1/auth/status", env.SDV_DATA_API_URL ?? BASE), {
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      if (res.status >= 500 || res.status === 408 || res.status === 429) throw new NoAnswer();
      const text = await res.text(); // a read that fails is no answer, too
      let body: { signup_enabled?: unknown } | null = null;
      try {
        body = JSON.parse(text);
      } catch {
        body = null; // a body that is not JSON is an answer: off
      }
      next = { on: res.ok && body?.signup_enabled === true, known: true };
    } catch {
      next = { on: flag.__sdvSignup?.on ?? false, known: flag.__sdvSignup?.known ?? false };
    }
  }
  flag.__sdvSignup = { ...next, at: now };
  return next.on;
}

/**
 * Customer accounts (Google, magic link, email + password) follow ONE switch,
 * sdv-db's `SDV_API_SIGNUP_ENABLED`, read through `refreshSignupFlag` and
 * trusted for a minute. Off, the providers are not registered and every
 * customer page and route answers 404; GitHub member sign-in is unaffected.
 * `SDV_SIGNUP_ENABLED=0` on Vercel forces it off whatever the API says.
 *
 * Sync on purpose (pages and #150 call it inline): it answers from the stored
 * flag and, once that is a minute old, refreshes it in the background, so a
 * dynamic page sees a flip about a minute later (an instance Vercel froze
 * finishes its refresh on its next request). Statically built pages keep the
 * value they were built with until the next deploy or revalidation.
 */
export function signupEnabled(env: Env = process.env, now = Date.now(), fetchImpl: typeof fetch = fetch): boolean {
  if (env.SDV_SIGNUP_ENABLED === "0") return false;
  const last = flag.__sdvSignup;
  if (!last || now - last.at >= SIGNUP_FLAG_TTL_MS) {
    // claim the refresh first, so concurrent requests start one fetch, not many
    flag.__sdvSignup = { on: last?.on ?? false, known: last?.known ?? false, at: now };
    void refreshSignupFlag(env, fetchImpl, now);
  }
  return last?.on ?? false;
}

/**
 * Accounts are definitely off: forced off, or the API said so. Not while the
 * answer is unknown (a cold start during an API blip), so the jwt callback
 * (lib/auth.ts) ends customer sessions only on this.
 */
export function signupKnownOff(env: Env = process.env): boolean {
  if (env.SDV_SIGNUP_ENABLED === "0") return true;
  const last = flag.__sdvSignup;
  return Boolean(last?.known && !last.on);
}

export type AuthCall =
  | {
      path: "/v1/auth/register" | "/v1/auth/verify-email" | "/v1/auth/login" | "/v1/auth/password-reset" | "/v1/auth/password-reset/confirm";
      body: Record<string, string>;
      /** The visitor, for sdv-db's per-IP throttles: required, or every visitor shares this server's bucket. */
      clientIp: string;
    }
  /** The site making the account for an address it proved: no visitor IP applies. */
  | { path: "/v1/auth/account"; body: { email: string } };

/** The proxy key and the Data API URL for `path`, or a throw. */
function proxied(path: string, env: Env): { url: URL; proxyKey: string } {
  const proxyKey = env.SDV_API_AUTH_PROXY_KEY;
  // Without it sdv-db keys every visitor on this server's IP, so five sign-ups
  // an hour would lock the whole site out: refuse loudly instead.
  if (!proxyKey) throw new Error("SDV_API_AUTH_PROXY_KEY is not set");
  const url = new URL(path, env.SDV_DATA_API_URL ?? BASE);
  // the proxy key (and passwords) go in this request: never over plain http, but
  // a local mock is fine
  if (url.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
    throw new Error("SDV_DATA_API_URL is not https");
  }
  return { url, proxyKey };
}

export async function authApi(call: AuthCall, env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const { url, proxyKey } = proxied(call.path, env);
  return fetchImpl(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-SDV-Proxy-Key": proxyKey,
      ...("clientIp" in call ? { "X-SDV-Client-IP": call.clientIp } : {}),
    },
    body: JSON.stringify(call.body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
}

export type OwnerCall = {
  method: "GET" | "POST";
  /** sdv-db honours X-SDV-Owner on these only (sdv-db#315). */
  path: `/v1/me/${string}`;
  /** The session's `owner` (`gh:` / `email:`). */
  owner: string;
  body?: unknown;
  /** Make the `email:` owner's account if sdv-db has none (see ownerApi). */
  createAccount?: boolean;
};

/**
 * sdv-db acting for the signed-in owner: the proxy key plus `X-SDV-Owner`.
 * sdv-db refuses owners with no account row, and a Google or email-link
 * customer has none until the site asks: with `createAccount`, for an
 * `email:` owner refused that way, this makes the account (`POST
 * /v1/auth/account`, free or academic) and calls once more. Every `email:` session proved its address (Google,
 * the mailbox, or verify-email), so that is the "signup flow itself".
 */
export async function ownerApi(call: OwnerCall, env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const { url, proxyKey } = proxied(call.path, env);
  const once = () =>
    fetchImpl(url, {
      method: call.method,
      headers: {
        "X-SDV-Proxy-Key": proxyKey,
        "X-SDV-Owner": call.owner,
        ...(call.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: call.body === undefined ? undefined : JSON.stringify(call.body),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  const res = await once();
  if (!call.createAccount || res.status !== 403 || !call.owner.startsWith("email:")) return res;
  const why = (await res.clone().json().catch(() => null)) as { detail?: { error?: unknown } } | null;
  if (why?.detail?.error !== "no_self_serve_account") return res;
  const made = await authApi({ path: "/v1/auth/account", body: { email: call.owner.slice("email:".length) } }, env, fetchImpl);
  if (made.ok) return once();
  // refused (internal account, blocked domain): the original 403 stands.
  // Anything else (accounts off, the site-wide hourly cap, an outage) is not
  // the visitor's doing: a 503, try later.
  return made.status === 403 ? res : new Response(null, { status: 503 });
}

/**
 * What the browser is told for an sdv-db status. Our own fixed text, never
 * sdv-db's body, and nothing that depends on whether the address has an
 * account (sdv-db already answers register and reset alike for every address).
 */
export function publicError(status: number): { status: number; message: string } {
  switch (status) {
    case 400:
      return { status: 400, message: "This link is invalid or has expired. Ask for a new one." };
    case 404:
      return { status: 404, message: "Accounts are not open yet." };
    case 422:
      return { status: 422, message: "Check the email address, or use a password of 12 to 256 characters." };
    case 429:
      return { status: 429, message: "Too many attempts. Wait a while and try again." };
    default:
      return { status: 503, message: "Email is not available right now. Try again later." };
  }
}

/** The one reply register, reset and magic-link requests give for every address. */
export const SENT_MESSAGE = "If this address can receive mail, a message is on its way to it.";

/** 12 to 256 characters after NFKC, sdv-db's rule (no composition rules). */
export function passwordProblem(password: unknown): string | null {
  if (typeof password !== "string" || !password.trim()) return "Enter a password.";
  const n = [...password.normalize("NFKC")].length;
  if (n < 12) return "Use at least 12 characters.";
  if (n > 256) return "Use at most 256 characters.";
  return null;
}

type Field = "email" | "token" | "password";

/**
 * One `/api/account/*` handler: validate the fields, call sdv-db, answer with
 * our own text. Off (404) while `signupEnabled()` is false. A 202 from sdv-db is
 * the same reply for every address; a 200 (a verified address) also returns
 * the address, so the page can sign the visitor straight in.
 */
export async function accountPost(
  req: Request,
  path: Exclude<AuthCall["path"], "/v1/auth/account">,
  fields: Field[],
  clientIp: string,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<Response> {
  if (!signupEnabled(env)) return Response.json({ ok: false, message: "Not found." }, { status: 404 });
  const raw = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const body: Record<string, string> = {};
  for (const f of fields) {
    const v = raw?.[f];
    if (f === "email") {
      const email = normalizeEmail(v);
      if (!email) return Response.json({ ok: false, message: "Enter a valid email address." }, { status: 422 });
      body.email = email;
    } else if (f === "password") {
      const problem = passwordProblem(v);
      if (problem) return Response.json({ ok: false, message: problem }, { status: 422 });
      body.password = v as string;
    } else {
      if (typeof v !== "string" || v.length < 10 || v.length > 200) {
        return Response.json({ ok: false, message: publicError(400).message }, { status: 400 });
      }
      body.token = v;
    }
  }
  let res: Response;
  try {
    res = await authApi({ path, body, clientIp }, env, fetchImpl);
  } catch (e) {
    console.warn(`account ${path} failed: ${(e as Error).message}`);
    const { status, message } = publicError(503);
    return Response.json({ ok: false, message }, { status });
  }
  if (res.status === 202) return Response.json({ ok: true, message: SENT_MESSAGE }, { status: 202 });
  if (res.ok) {
    const out = (await res.json().catch(() => null)) as { email?: unknown } | null;
    return Response.json({ ok: true, email: typeof out?.email === "string" ? out.email : undefined });
  }
  const { status, message } = publicError(res.status);
  return Response.json({ ok: false, message }, { status, headers: retryAfter(res) });
}

function retryAfter(res: Response): Record<string, string> {
  const v = res.headers.get("retry-after");
  return v && /^\d+$/.test(v) ? { "Retry-After": v } : {};
}

/** A same-site path to return to after sign-in, else "/": no scheme, no `//host`, no `/\host`. */
export function safeCallback(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  return /[\u0000-\u001f\\]/.test(raw) ? "/" : raw;
}
