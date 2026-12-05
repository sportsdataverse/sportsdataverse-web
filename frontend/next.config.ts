import type { NextConfig } from "next";
import path from "node:path";
import { withSentryConfig } from "@sentry/nextjs/config";

// Sentry is inert unless SENTRY_DSN is set at build time (see lib/sentryOptions.ts).
// The DSN is public by design; it is inlined into the client bundle below.
// The one switch. NEXT_PUBLIC_SENTRY_DSN is derived from it below (`env` wins over a
// NEXT_PUBLIC_ variable of the same name), so unsetting SENTRY_DSN turns Sentry off.
const SENTRY_DSN = process.env.SENTRY_DSN || "";

/** The DSN's ingest origin (e.g. https://o123.ingest.us.sentry.io), for connect-src. */
function sentryIngestOrigin(dsn: string): string | null {
  if (!dsn) return null;
  try {
    return new URL(dsn).origin;
  } catch {
    return null;
  }
}
const SENTRY_ORIGIN = sentryIngestOrigin(SENTRY_DSN);

// ponytail: CSP is enforced, with no report endpoint (violations show in the browser
// console). A new third-party script, iframe or fetch host must be added here first,
// or the browser blocks it. A nonce-based script-src needs every page dynamic, so
// 'unsafe-inline' stays.
const CSP = [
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
  `connect-src 'self' https://plausible.io https://api.github.com https://github.com https://*.githubusercontent.com https://data.sportsdataverse.org https://cdn.jsdelivr.net https://extensions.duckdb.org https://api.emailjs.com https://vercel.live wss://ws-us3.pusher.com${SENTRY_ORIGIN ? ` ${SENTRY_ORIGIN}` : ""}`,
  "worker-src 'self' blob:",
  "frame-src https://codepen.io https://codesandbox.io https://www.youtube.com https://saiemgilani.substack.com https://vercel.live",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  // next-auth's built-in sign-in/sign-out pages post to NEXTAUTH_URL, the apex
  // sportsdataverse.org (308 to www), then redirect to GitHub. 'self' is only www.
  "form-action 'self' https://sportsdataverse.org https://github.com",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  // no includeSubDomains/preload: the *.sportsdataverse.org docs sites are hosted elsewhere
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Content-Security-Policy", value: CSP },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  // Pin the workspace root (a stray lockfile in the home dir otherwise gets
  // mis-detected as the Turbopack root).
  turbopack: {
    root: path.resolve(__dirname),
  },
  // lib/postSlugs.ts reads these at request time to reject view POSTs for slugs
  // that are not real posts; the dynamic path isn't traced on its own.
  // /sitemap.xml globs these and the (site) page files (globby isn't traced) if it is
  // ever revalidated at runtime.
  outputFileTracingIncludes: {
    "/api/views/\\[slug\\]":["./posts/*.mdx", "./snippets/*.mdx"],
    "/sitemap.xml": ["./posts/*.mdx", "./snippets/*.mdx", "./app/**/page.tsx"],
  },
  reactStrictMode: true,
  // next-auth v5 (beta) ships ESM that imports `next/server`; as an
  // externalized package Node can't resolve that subpath, so bundle it.
  transpilePackages: ["next-auth"],
  images: {
    // Next 16: `domains` is deprecated; use remotePatterns (scoped to hosts we
    // actually render). Pruned the unused portfolio-template hosts.
    remotePatterns: [
      { protocol: "https", hostname: "raw.githubusercontent.com" },
      { protocol: "https", hostname: "avatars.githubusercontent.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
      { protocol: "https", hostname: "i.imgur.com" },
      { protocol: "https", hostname: "imgur.com" },
    ],
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  env: {
    NEXT_PUBLIC_SENTRY_DSN: SENTRY_DSN,
    // Vercel sets VERCEL_ENV (production | preview | development) at build time
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.VERCEL_ENV || "development",
  },
};

// Source maps go to Sentry only when SENTRY_AUTH_TOKEN (+ SENTRY_ORG,
// SENTRY_PROJECT) is set at build time; otherwise the plugin uploads nothing.
const uploadSourceMaps = Boolean(process.env.SENTRY_AUTH_TOKEN);

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
  // No managed /sentry-tunnel route: on Vercel builds the plugin otherwise writes a
  // public POST route plus a rewrite. The browser posts to the ingest host instead.
  tunnelRoute: false,
  // The client route manifest names routes for traces; keep the /platform tree
  // (admin pages included) out of the public bundle, and inject nothing without a DSN.
  routeManifestInjection: SENTRY_DSN ? { exclude: [/^\/platform(\/|$)/] } : false,
  widenClientFileUpload: uploadSourceMaps,
  sourcemaps: {
    disable: !uploadSourceMaps,
    // never leave .map files on the public deployment
    deleteSourcemapsAfterUpload: true,
  },
  // keep the client bundle small: no SDK debug logging, no Session Replay code
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeReplayShadowDom: true,
    excludeReplayIframe: true,
    excludeReplayWorker: true,
  },
});
