type SentryBrowser = typeof import("./sentryBrowser.ts");

let loading: Promise<SentryBrowser | null> | null = null;
let loaded: SentryBrowser | null = null;

/** Give the browser a chance to paint before competing for bandwidth and
 * main-thread time. Errors during startup still load the SDK immediately. */
export function startSentry(): void {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN || loaded) return;

  function onError(event: ErrorEvent) {
    if (!loaded && event.error instanceof Error) captureClientError(event.error);
  }
  function onRejection(event: PromiseRejectionEvent) {
    if (!loaded && event.reason instanceof Error) captureClientError(event.reason);
  }
  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);

  async function start() {
    cancelAnimationFrame(frame);
    await loadSentry();
    window.removeEventListener("error", onError);
    window.removeEventListener("unhandledrejection", onRejection);
  }

  // Animation frames can pause in background tabs. Bound the wait there too.
  const fallback = window.setTimeout(start, 2000);
  const frame = requestAnimationFrame(() => {
    clearTimeout(fallback);
    window.setTimeout(start, 0);
  });
}

export function loadSentry(): Promise<SentryBrowser | null> {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN) return Promise.resolve(null);
  loading ??= import("./sentryBrowser.ts")
    .then((Sentry) => {
      Sentry.init(Sentry.sentryOptions());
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

/** Reports a startup or React boundary error (loads the SDK if needed). */
export function captureClientError(error: unknown): void {
  void loadSentry().then((Sentry) => Sentry?.captureException(error));
}
