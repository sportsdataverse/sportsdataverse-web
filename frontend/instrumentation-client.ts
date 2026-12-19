import { captureRouterTransition, startSentry } from "@lib/sentryClient";

// Browser errors and (sampled) navigation traces. No Session Replay: it records the page.
// The SDK loads lazily, and not at all without a DSN (see lib/sentryClient.ts).
startSentry();

export function onRouterTransitionStart(href: string, navigationType: string): void {
  captureRouterTransition(href, navigationType);
}
