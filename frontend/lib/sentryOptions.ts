import { scrubEvent } from "./sentryScrub";

/**
 * Sentry options shared by the client, server and edge runtimes.
 *
 * Inert without a DSN: `enabled` is false and nothing is sent. The DSN and the
 * environment are inlined at build time by next.config.ts (`env`), so set
 * `SENTRY_DSN` in Vercel and redeploy to turn it on.
 */
export function sentryOptions() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;
  return {
    dsn,
    enabled: Boolean(dsn),
    environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || "development",
    // No IPs, cookies, request bodies or user identity from the SDK itself...
    sendDefaultPii: false,
    // ...and a second pass over everything that is sent (lib/sentryScrub.ts).
    beforeSend: scrubEvent,
    beforeSendTransaction: scrubEvent,
    // Low: the free tier's span quota, and the site needs errors far more than traces.
    tracesSampleRate: 0.05,
  };
}
