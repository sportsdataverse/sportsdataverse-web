import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@lib/sentryOptions";

// Node.js runtime (route handlers, server components). Loaded by instrumentation.ts.
Sentry.init(sentryOptions());
