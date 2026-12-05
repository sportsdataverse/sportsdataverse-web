import { sentryOptions } from "./sentryOptions.ts";

type SentryBrowser = typeof import("./sentryBrowser.ts");

let loading: Promise<SentryBrowser | null> | null = null;

/**
 * Loads and starts the browser SDK on first use, and only when a DSN was built
 * in. The SDK sits in its own chunk, so without a DSN no page downloads it, and
 * with one it loads alongside hydration instead of blocking it. Shortcut:
 * an uncaught error thrown before that chunk arrives is not reported.
 */
export function loadSentry(): Promise<SentryBrowser | null> {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return Promise.resolve(null);
  loading ??= import("./sentryBrowser.ts")
    .then((Sentry) => {
      Sentry.init(sentryOptions());
      return Sentry;
    })
    .catch(() => {
      loading = null; // an ad blocker or a failed chunk load must never break the page; retry next time
      return null;
    });
  return loading;
}

/** Reports an error caught by a React error boundary (loads the SDK if needed). */
export function captureClientError(error: unknown): void {
  void loadSentry().then((Sentry) => Sentry?.captureException(error));
}
