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
const flag = globalThis as { __sdvSignup?: { on: boolean; known: boolean; google?: boolean; at: number } };

/**
 * Plain fetch, from under Next's wrapper (Next keeps the original on
 * `fetch._nextOriginalFetch` for callers like this one). The status call only
 * refreshes the flag above, which has its own one-minute TTL, so it must not
 * touch the page being rendered. Through Next's fetch, the `no-store` refresh
 * that signupEnabled() starts from SiteFooter while a static page such as
 * /blog/[slug] renders at runtime throws "Page changed from static to dynamic"
 * (Sentry SPORTSDATAVERSE-WEB-3); a cached fetch instead would set every such
 * page's revalidate to its own.
 */
export function untrackedFetch(f: typeof fetch = globalThis.fetch): typeof fetch {
  return (f as typeof fetch & { _nextOriginalFetch?: typeof fetch })._nextOriginalFetch ?? f;
}

/** No answer: keep the last one. 408/429 and 5xx are the API (or a proxy) not answering. */
class NoAnswer extends Error {}

/**
 * The preview list (sdv-db's `SDV_API_SIGNUP_ALLOWLIST`, docs/api-tiers.md): a
 * Vercel preview build asks with the site's proxy key, and sdv-db answers it
 * on while signup is still off for everyone else, production included.
 */
function statusHeaders(env: Env, url: URL): Record<string, string> | undefined {
  const key = env.SDV_API_AUTH_PROXY_KEY;
  // the key never goes over plain http (a local mock is fine), as in proxied()
  const safe = url.protocol === "https:" || ["localhost", "127.0.0.1"].includes(url.hostname);
  return env.VERCEL_ENV === "preview" && key && safe ? { "X-SDV-Proxy-Key": key } : undefined;
}

/**
 * Ask the Data API whether customer accounts are on: `GET /v1/auth/status`
 * answers `{"signup_enabled": true}` when sdv-db's `SDV_API_SIGNUP_ENABLED=1`
 * (or, to a preview build, while its preview list is set).
 * Any other answer (`false`, a 4xx such as an sdv-db without the route, a body
 * that isn't that JSON) is off. No answer (5xx, 408, 429, a timeout, a network
 * error, a body that fails to arrive) keeps the last one, off and unknown if
 * there is none: a restarting API must not end every customer's session (the
 * lib/auth.ts jwt callback ends them only on a known off). `SDV_SIGNUP_ENABLED=0`
 * skips the call. Stores the result for `signupEnabled()`; instrumentation.ts
 * awaits this once per server instance, before the first request.
 */
export async function refreshSignupFlag(env: Env = process.env, fetchImpl: typeof fetch = untrackedFetch(), now = Date.now()): Promise<boolean> {
  let next: { on: boolean; known: boolean; google?: boolean };
  if (env.SDV_SIGNUP_ENABLED === "0") {
    next = { on: false, known: true };
  } else {
    try {
      const url = new URL("/v1/auth/status", env.SDV_DATA_API_URL ?? BASE);
      const res = await fetchImpl(url, {
        cache: "no-store",
        headers: statusHeaders(env, url),
        signal: AbortSignal.timeout(3000),
      });
      if (res.status >= 500 || res.status === 408 || res.status === 429) throw new NoAnswer();
      const text = await res.text(); // a read that fails is no answer, too
      let body: { signup_enabled?: unknown; google_enabled?: unknown } | null = null;
      try {
        body = JSON.parse(text);
      } catch {
        body = null; // a body that is not JSON is an answer: off
      }
      next = { on: res.ok && body?.signup_enabled === true, known: true, google: res.ok && body?.google_enabled === true };
    } catch {
      next = { on: flag.__sdvSignup?.on ?? false, known: flag.__sdvSignup?.known ?? false, google: flag.__sdvSignup?.google };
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
export function signupEnabled(env: Env = process.env, now = Date.now(), fetchImpl: typeof fetch = untrackedFetch()): boolean {
  if (env.SDV_SIGNUP_ENABLED === "0") return false;
  const last = flag.__sdvSignup;
  if (!last || now - last.at >= SIGNUP_FLAG_TTL_MS) {
    // claim the refresh first, so concurrent requests start one fetch, not many
    flag.__sdvSignup = { ...last, on: last?.on ?? false, known: last?.known ?? false, at: now };
    void refreshSignupFlag(env, fetchImpl, now);
  }
  return last?.on ?? false;
}

/**
 * Google sign-in is offered: accounts are on and sdv-db can check Google's
 * tokens (`google_enabled` from `GET /v1/auth/status`: its
 * `SDV_API_GOOGLE_CLIENT_ID` is set). Without that, sdv-db answers every Google
 * sign-in 503, so the button would only ever fail.
 */
export function googleEnabled(env: Env = process.env, now = Date.now(), fetchImpl: typeof fetch = untrackedFetch()): boolean {
  return signupEnabled(env, now, fetchImpl) && flag.__sdvSignup?.google === true;
}

/** Google sign-in can be offered here: sdv-db can check it, and the site has its OAuth client. */
export function googleOffered(env: Env = process.env): boolean {
  return googleEnabled(env) && Boolean(env.GOOGLE_ID && env.GOOGLE_SECRET);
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
      path:
        | "/v1/auth/register"
        | "/v1/auth/magic-link"
        | "/v1/auth/verify-email"
        | "/v1/auth/login"
        | "/v1/auth/password-reset"
        | "/v1/auth/password-reset/confirm";
      body: Record<string, string>;
      /** The visitor, for sdv-db's per-IP throttles: required, or every visitor shares this server's bucket. */
      clientIp: string;
    }
  /** Sign in (making the account on first use) with a proof sdv-db checks itself (sdv-db#330). */
  | { path: "/v1/auth/account"; body: AccountProof; /** The visitor, for sdv-db's sign-in log. */ clientIp?: string }
  /** Whose address a sign-in link opens, without spending it. */
  | { path: "/v1/auth/magic-link/peek"; body: { token: string } };

export type AccountProof = { magic_token: string } | { google_id_token: string };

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
      ...("clientIp" in call && call.clientIp ? { "X-SDV-Client-IP": call.clientIp } : {}),
    },
    body: JSON.stringify(call.body),
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
}

/**
 * Tell sdv-db about a sign-in the site handled itself (GitHub): one row in its sign-in
 * log (`POST /v1/auth/signin-event`). Best-effort and silent: without the proxy key, or
 * with the Data API down, the sign-in goes on unrecorded.
 */
export async function reportSignIn(
  event: { owner: string | null; method: "github"; ok: boolean; reason?: string },
  clientIp: string | undefined,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  try {
    const { url, proxyKey } = proxied("/v1/auth/signin-event", env);
    await fetchImpl(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SDV-Proxy-Key": proxyKey,
        ...(clientIp ? { "X-SDV-Client-IP": clientIp } : {}),
      },
      body: JSON.stringify(event),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // the log is best-effort
  }
}

export type OwnerCall = {
  method: "GET" | "POST" | "PATCH" | "PUT";
  /** sdv-db honours X-SDV-Owner on these only (sdv-db#315). */
  path: `/v1/me/${string}`;
  /** The session's `owner` (`gh:` / `email:`). */
  owner: string;
  body?: unknown;
  /** The browser's address, for sdv-db's per-IP limits (it trusts it only with the proxy key). */
  clientIp?: string;
  /** Give up after this long (default 15 s). */
  timeoutMs?: number;
  signal?: AbortSignal;
};

/**
 * sdv-db acting for the signed-in owner: the proxy key plus `X-SDV-Owner`.
 * sdv-db makes an `email:` account only at a proved sign-in (`provedAccount`,
 * or verify-email for a password), and refuses an `email:` owner that never
 * proved its address there: 403 `address_not_proved` (lib/addressProof.ts). Send that
 * visitor through sign-in; retrying cannot help.
 */
export async function ownerApi(call: OwnerCall, env: Env = process.env, fetchImpl: typeof fetch = fetch): Promise<Response> {
  const { url, proxyKey } = proxied(call.path, env);
  return fetchImpl(url, {
    method: call.method,
    headers: {
      "X-SDV-Proxy-Key": proxyKey,
      "X-SDV-Owner": call.owner,
      ...(call.clientIp ? { "X-SDV-Client-IP": call.clientIp } : {}),
      ...(call.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
    cache: "no-store",
    redirect: "error", // Never forward the proxy secret or owner to a redirect target.
    signal: call.signal ? AbortSignal.any([call.signal, AbortSignal.timeout(call.timeoutMs ?? 15000)]) : AbortSignal.timeout(call.timeoutMs ?? 15000),
  });
}

/**
 * Sign in with a proof sdv-db checks itself (`POST /v1/auth/account`): a link
 * it mailed, or a Google ID token. On first use it makes the account (free, or
 * academic for .edu / .ac.uk) and marks the address proved. The owner comes
 * from sdv-db, never from the site. 400/403/422: refused (a used link, an
 * address that cannot sign in); 429: try later; anything else: unavailable.
 */
export async function provedAccount(
  proof: AccountProof,
  clientIp?: string,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<{ owner: string; email: string; sessionVersion: number } | "refused" | "rate_limited" | "unavailable"> {
  let res: Response;
  try {
    res = await authApi({ path: "/v1/auth/account", body: proof, clientIp }, env, fetchImpl);
  } catch {
    return "unavailable";
  }
  if (res.status === 400 || res.status === 403 || res.status === 422) return "refused";
  if (res.status === 429) return "rate_limited";
  if (res.status !== 200) return "unavailable";
  const out = (await res.json().catch(() => null)) as { owner?: unknown; email?: unknown; session_version?: unknown } | null;
  if (typeof out?.owner !== "string" || !out.owner.startsWith("email:") || typeof out.email !== "string") return "unavailable";
  return { owner: out.owner, email: out.email, sessionVersion: versionOf(out.session_version) ?? 0 };
}

/** A session version as sdv-db sends it (a non-negative integer), else null. */
export function versionOf(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/**
 * The account's session version now (`GET /v1/me/session`):
 * - a number;
 * - "gone" when sdv-db has no self-serve account for the owner (deleted, or moved to
 *   an internal tier): that session ends;
 * - "absent" on a 404 (an sdv-db without the route, or signup off): nothing to check;
 * - "unknown" for anything else (down, slow, a refused proxy key). The jwt callback
 *   keeps a session through "unknown" only for a grace period.
 * A refused check (a 4xx other than 404, 408, 429) is logged: revocation can't land
 * while it lasts.
 */
export async function currentSessionVersion(
  owner: string,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<number | "gone" | "absent" | "unknown"> {
  try {
    const res = await ownerApi({ method: "GET", path: "/v1/me/session", owner, timeoutMs: 3000 }, env, fetchImpl);
    if (res.ok) return versionOf(((await res.json().catch(() => null)) as { session_version?: unknown } | null)?.session_version) ?? "unknown";
    if (res.status === 404) return "absent";
    const out = (await res.json().catch(() => null)) as { detail?: { error?: unknown } } | null;
    if (res.status === 403 && out?.detail?.error === "no_self_serve_account") return "gone";
    if (res.status < 500 && res.status !== 408 && res.status !== 429) console.warn(`session version check refused: HTTP ${res.status}`);
    return "unknown";
  } catch {
    return "unknown";
  }
}

/** The password provider's user from sdv-db's `/v1/auth/login` answer, or null when it isn't one. */
export function passwordUser(body: unknown): { id: string; email: string; sessionVersion?: number } | null {
  const b = body as { owner?: unknown; email?: unknown; session_version?: unknown } | null;
  if (typeof b?.owner !== "string" || !b.owner.startsWith("email:") || typeof b.email !== "string") return null;
  // no version: an sdv-db without session versions (the token then counts as 0, and is not "versioned")
  return { id: b.owner, email: b.email, sessionVersion: versionOf(b.session_version) ?? undefined };
}

/**
 * The address a live sign-in link opens, without spending it. `invalid`: a bad,
 * used or expired link (400; a malformed one never reaches sdv-db).
 * `unavailable`: sdv-db could not say (429, 5xx, no answer), so the link may
 * still be good and the page must not call it invalid.
 */
export async function peekMagicLink(
  token: unknown,
  env: Env = process.env,
  fetchImpl: typeof fetch = fetch
): Promise<{ email: string } | { problem: "invalid" | "unavailable" }> {
  if (typeof token !== "string" || token.length < 10 || token.length > 200) return { problem: "invalid" };
  try {
    const res = await authApi({ path: "/v1/auth/magic-link/peek", body: { token } }, env, fetchImpl);
    if (res.status === 400 || res.status === 404 || res.status === 422) return { problem: "invalid" };
    if (!res.ok) return { problem: "unavailable" };
    const out = (await res.json().catch(() => null)) as { email?: unknown } | null;
    return typeof out?.email === "string" ? { email: out.email } : { problem: "unavailable" };
  } catch {
    return { problem: "unavailable" };
  }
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
  path: Exclude<AuthCall["path"], "/v1/auth/account" | "/v1/auth/magic-link/peek">,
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
  const { status, message } =
    res.status === 422 && !fields.includes("password")
      ? { status: 422, message: "Check the email address: this one can't be used here." } // a bad or blocked address
      : publicError(res.status);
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
