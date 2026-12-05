import { sentryOptions } from "./sentryOptions.ts";

type SentryBrowser = typeof import("./sentryBrowser.ts");

let loading: Promise<SentryBrowser | null> | null = null;
let loaded: SentryBrowser | null = null;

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
      loaded = Sentry;
      return Sentry;
    })
    .catch(() => {
      loading = null; // an ad blocker or a failed chunk load must never break the page; retry next time
      return null;
    });
  return loading;
}

/** Starts a navigation trace if the SDK is up (whichever load attempt succeeded); no-op otherwise. */
export function captureRouterTransition(href: string, navigationType: string): void {
  loaded?.captureRouterTransitionStart(href, navigationType);
}

/** Reports an error caught by a React error boundary (loads the SDK if needed). */
export function captureClientError(error: unknown): void {
  void loadSentry().then((Sentry) => Sentry?.captureException(error));
}
