import * as Sentry from "@sentry/nextjs";

export async function register() {
  // Without a DSN the server SDK is never initialised (it would start OpenTelemetry
  // on every cold start for nothing). Next 16 runs proxy.ts on Node.js and no route
  // opts into the edge runtime, so there is no edge config.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PUBLIC_SENTRY_DSN) {
    await import("./sentry.server.config");
  }
  // Customer accounts follow the Data API's switch (lib/accountApi.ts): learn it
  // before the first request, which would otherwise see accounts off. Bounded
  // by the call's 3 s timeout: a hung API delays a cold start, never blocks it.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { refreshSignupFlag } = await import("./lib/accountApi");
    await refreshSignupFlag();
  }
}

// Errors from server components, route handlers and proxy.ts (a no-op until init).
export const onRequestError = Sentry.captureRequestError;
