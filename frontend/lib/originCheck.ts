/**
 * CSRF guard for the cookie-authenticated API. A browser always sends `Origin`
 * on a cross-site POST, so when the header is present it must name this host.
 * A request with no `Origin` (curl, the CI bearer-token callers, server to
 * server) passes here; the route's own auth still decides it.
 *
 * Wired for every mutating /api request in `proxy.ts`. next-auth's own routes
 * are excluded there: they carry their own CSRF token.
 */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function originAllowed(method: string, origin: string | null, host: string | null): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return true;
  if (origin === null) return true;
  if (!host) return false;
  try {
    // `Origin: null` (sandboxed frames, opaque redirects) fails to parse: refused.
    return new URL(origin).host === host.trim().toLowerCase();
  } catch {
    return false;
  }
}

/** The host the browser addressed: Vercel's `x-forwarded-host` (first hop), else `Host`. */
export function requestHost(headers: Headers): string | null {
  return headers.get("x-forwarded-host")?.split(",")[0]?.trim() || headers.get("host");
}
