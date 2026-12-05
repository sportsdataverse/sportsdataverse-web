import type { init } from "@sentry/nextjs";
import { scrubEvent, scrubSpan, scrubString } from "./sentryScrub.ts";

type SentryInitOptions = NonNullable<Parameters<typeof init>[0]>;
type Integration = Extract<NonNullable<SentryInitOptions["integrations"]>, readonly unknown[]>[number];

/**
 * The envelope's trace header (dynamic sampling context) copies the root span's
 * name as `transaction` before any beforeSend* hook runs, so scrub it when created.
 */
const scrubTraceHeader: Integration = {
  name: "ScrubTraceHeader",
  setup(client) {
    client.on("createDsc", (dsc) => {
      if (dsc.transaction) dsc.transaction = scrubString(dsc.transaction);
    });
  },
};

/**
 * Sentry options shared by the browser and the Node.js server.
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
    // SDK v11 collects user info (IP), cookies, headers, bodies and query strings by
    // default; turn all of it off. (`sendDefaultPii` no longer exists in v11.)
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: ["user-agent", "content-type", "accept"] }, response: false },
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      databaseQueryData: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    // ...and a second pass over every error and span that is sent (lib/sentryScrub.ts).
    beforeSend: scrubEvent,
    beforeSendSpan: scrubSpan,
    integrations: (defaults: Integration[]) => [...defaults, scrubTraceHeader],
    // Low: the free tier's span quota, and the site needs errors far more than traces.
    tracesSampleRate: 0.05,
  } satisfies SentryInitOptions;
}
