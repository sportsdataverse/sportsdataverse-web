import type { NextConfig } from "next";
import path from "node:path";

// ponytail: CSP ships Report-Only (violations go to the browser console, no
// report endpoint). Enforce it once the preview and prod consoles are clean;
// a nonce-based script-src needs every page dynamic, so 'unsafe-inline' stays.
const CSP = [
  "default-src 'self'",
  // vercel.live + pusher: the toolbar Vercel injects on preview deployments
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://plausible.io https://cdn.jsdelivr.net https://vercel.live",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // DuckDB-WASM (jsDelivr) reads release parquet via github.com redirects
  "connect-src 'self' https://plausible.io https://api.github.com https://github.com https://*.githubusercontent.com https://data.sportsdataverse.org https://cdn.jsdelivr.net https://api.emailjs.com https://vercel.live wss://ws-us3.pusher.com",
  "worker-src 'self' blob:",
  "frame-src https://codepen.io https://codesandbox.io https://www.youtube.com https://saiemgilani.substack.com https://vercel.live",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  // next-auth's built-in sign-in page posts, then redirects to GitHub
  "form-action 'self' https://github.com",
  "object-src 'none'",
].join("; ");

const SECURITY_HEADERS = [
  // no includeSubDomains/preload: the *.sportsdataverse.org docs sites are hosted elsewhere
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Content-Security-Policy-Report-Only", value: CSP },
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
  outputFileTracingIncludes: {
    "/api/views/\\[slug\\]":["./posts/*.mdx", "./snippets/*.mdx"],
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
};

export default nextConfig;
