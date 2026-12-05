/**
 * PII scrubbing for every Sentry event this site sends (client, server, edge).
 *
 * `sendDefaultPii: false` already keeps the SDK from attaching IPs, cookies and
 * request bodies; this is the second layer, for what leaks in through error
 * messages, breadcrumbs, URLs and extra context. It is pure (no Sentry import)
 * so `node --test` can exercise it, and it errs toward over-scrubbing.
 */

export const FILTERED = "[Filtered]";

// Object keys whose value is dropped wholesale, wherever they appear.
const SENSITIVE_KEY =
  /^(?:authorization|proxy-authorization|cookie|cookies|set-cookie|x-api-key|api[-_]?key|apikey|x-vercel-oidc-token|[a-z_-]*token|[a-z_-]*secret|password|passwd|email|e-mail|ip_address|ip)$/i;

// [pattern, replacement] pairs applied to every string, in order.
const STRING_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  // credentials in a URL: scheme://user:pass@host (e.g. a MongoDB URI)
  [/([a-z][a-z0-9+.-]*:\/\/)[^\s/@:]+:[^\s/@]+@/gi, `$1${FILTERED}@`],
  // query/fragment parameters that carry secrets or identity (OAuth code/state too)
  [/([?&#][\w.-]*(?:key|token|secret|password|passwd|code|state|email|signature|sig|session)[\w.-]*=)[^&#\s"'<>]*/gi, `$1${FILTERED}`],
  // Authorization header values
  [/\b(Bearer|Basic|token)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${FILTERED}`],
  // SportsDataverse API keys (sdv_ + token_urlsafe(32)) and checkout tokens
  [/\bsdv_[A-Za-z0-9_-]{32,}/g, FILTERED],
  [/\bck_[A-Za-z0-9_-]{24,}/g, FILTERED],
  // GitHub, Resend and Supabase/JWT-style tokens
  [/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g, FILTERED],
  [/\bre_[A-Za-z0-9_]{20,}/g, FILTERED],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, FILTERED],
  // email addresses
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, FILTERED],
];

export function scrubString(value: string): string {
  let out = value;
  for (const [pattern, replacement] of STRING_RULES) out = out.replace(pattern, replacement);
  return out;
}

const MAX_DEPTH = 12;

/** Returns a scrubbed copy of `value`: sensitive keys dropped, every string rewritten. */
export function scrubValue<T>(value: T, depth = 0, seen: WeakSet<object> = new WeakSet()): T {
  if (typeof value === "string") return scrubString(value) as T;
  if (value === null || typeof value !== "object") return value;
  if (depth > MAX_DEPTH || seen.has(value)) return FILTERED as T;
  seen.add(value);
  if (Array.isArray(value)) return value.map((v) => scrubValue(v, depth + 1, seen)) as T;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SENSITIVE_KEY.test(k) ? FILTERED : scrubValue(v, depth + 1, seen);
  }
  return out as T;
}

/**
 * `beforeSend` / `beforeSendTransaction` hook. Structural type so this file
 * needs no Sentry import; the SDK's Event satisfies it.
 */
type EventShape = { user?: unknown; request?: unknown; sdkProcessingMetadata?: unknown; [key: string]: unknown };

export function scrubEvent<E extends object>(event: E): E {
  // sdkProcessingMetadata holds live SDK objects (scopes) and is never sent: pass it through untouched.
  const { sdkProcessingMetadata, ...rest } = event as EventShape;
  const scrubbed = scrubValue(rest) as EventShape;
  // The site never identifies users to Sentry; drop whatever an integration attached.
  delete scrubbed.user;
  if (sdkProcessingMetadata !== undefined) scrubbed.sdkProcessingMetadata = sdkProcessingMetadata;
  const request = scrubbed.request as { cookies?: unknown; data?: unknown } | undefined;
  if (request) {
    delete request.cookies;
    delete request.data;
  }
  return scrubbed as E;
}
