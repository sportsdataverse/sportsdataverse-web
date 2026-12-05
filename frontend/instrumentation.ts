import * as Sentry from "@sentry/nextjs";

export async function register() {
  // Without a DSN the server SDK is never initialised (it would start OpenTelemetry
  // on every cold start for nothing). Next 16 runs proxy.ts on Node.js and no route
  // opts into the edge runtime, so there is no edge config.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PUBLIC_SENTRY_DSN) {
    await import("./sentry.server.config");
  }
}

// Errors from server components, route handlers and proxy.ts (a no-op until init).
export const onRequestError = Sentry.captureRequestError;
