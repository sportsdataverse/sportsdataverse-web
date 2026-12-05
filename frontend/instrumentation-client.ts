import { loadSentry } from "@lib/sentryClient";

// Browser errors and (sampled) navigation traces. No Session Replay: it records the page.
// The SDK loads lazily, and not at all without a DSN (see lib/sentryClient.ts).
let routerTransitionStart: ((href: string, navigationType: string) => void) | undefined;
void loadSentry().then((Sentry) => {
  routerTransitionStart = Sentry?.captureRouterTransitionStart;
});

export function onRouterTransitionStart(href: string, navigationType: string): void {
  routerTransitionStart?.(href, navigationType);
}
