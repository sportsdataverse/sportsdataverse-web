import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@lib/sentryOptions";

// Browser errors and (sampled) navigation traces. No Session Replay: it records the page.
Sentry.init(sentryOptions());

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
