import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@lib/sentryOptions";

// Edge runtime (proxy.ts, edge routes). Loaded by instrumentation.ts.
Sentry.init(sentryOptions());
