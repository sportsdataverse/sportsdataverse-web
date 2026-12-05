import type { init } from "@sentry/nextjs";
import { scrubEvent, scrubSpan, scrubSpanName } from "./sentryScrub.ts";

/** Matches a relative URL (`/api/x`), never a protocol-relative or absolute one. */
export const TRACE_TARGET = /^\/(?!\/)/;

type SentryInitOptions =NonNullable<Parameters<typeof init>[0]>;
type Integration = Extract<NonNullable<SentryInitOptions["integrations"]>, readonly unknown[]>[number];

/**
 * Two places no beforeSend* hook reaches: the envelope trace header (dynamic
 * sampling context) copies the root span name as `transaction`, and
 * release-health sessions copy the scope user's IP and id. Scrub both as they are made.
 */
const scrubOutsideHooks: Integration = {
  name: "ScrubOutsideHooks",
  setup(client) {
    client.on("createDsc", (dsc) => {
      if (dsc.transaction) dsc.transaction = scrubSpanName(dsc.transaction);
    });
    client.on("beforeSendSession", (session) => {
      if ("aggregates" in session) {
        if (session.attrs) delete session.attrs.ip_address;
      } else {
        session.ipAddress = undefined;
        session.did = undefined;
      }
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
    // First, so its hooks exist before any other integration's setup can send a session.
    integrations: (defaults: Integration[]) => [scrubOutsideHooks, ...defaults],
    // Low: the free tier's span quota, and the site needs errors far more than traces.
    tracesSampleRate: 0.05,
    // Trace headers only on same-origin relative requests: in the browser that matches the
    // default; on the server outgoing URLs are absolute, so none get them (the server
    // default is every fetch, which would hand Stripe, GitHub and the rest our routes).
    tracePropagationTargets: [TRACE_TARGET],
  } satisfies SentryInitOptions;
}
