// The site's Content-Security-Policy, enforced by next.config.ts. It lives here, free of
// Sentry imports, so test/csp.test.ts checks the exact string the header sends.
//
// ponytail: no report endpoint (violations show in the browser console). A new
// third-party script, iframe or fetch host must be added here first, or the browser
// blocks it. A nonce-based script-src needs every page dynamic, so 'unsafe-inline' stays.

/** The policy string. `sentryOrigin` is the DSN's ingest origin, or null when Sentry is off. */
export function buildCsp(sentryOrigin: string | null): string {
  return [
    "default-src 'self'",
    // vercel.live + pusher: the toolbar Vercel injects on preview deployments
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://plausible.io https://cdn.jsdelivr.net https://vercel.live",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    // DuckDB-WASM (jsDelivr) reads release parquet via github.com redirects, and its
    // worker autoloads the parquet/json extensions from extensions.duckdb.org on first
    // use (a block there surfaces only as "function signature mismatch" in the worker)
    // + the Sentry ingest host, when a DSN is configured
    `connect-src 'self' https://plausible.io https://api.github.com https://github.com https://*.githubusercontent.com https://data.sportsdataverse.org https://cdn.jsdelivr.net https://extensions.duckdb.org https://api.emailjs.com https://vercel.live wss://ws-us3.pusher.com${sentryOrigin ? ` ${sentryOrigin}` : ""}`,
    "worker-src 'self' blob:",
    "frame-src https://codepen.io https://codesandbox.io https://www.youtube.com https://saiemgilani.substack.com https://vercel.live",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    // next-auth's built-in sign-in/sign-out pages post to NEXTAUTH_URL, then redirect to
    // GitHub. NEXTAUTH_URL must be the site's own origin (https://www.sportsdataverse.org),
    // or 'self' does not cover the post and the browser blocks it.
    "form-action 'self' https://github.com",
    "object-src 'none'",
  ].join("; ");
}
