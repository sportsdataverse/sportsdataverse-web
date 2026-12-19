// The only browser SDK members the site uses. lib/sentryClient.ts imports this
// module dynamically, so named imports here (not the whole namespace) let the
// bundler drop the rest of the SDK from the lazy chunk.
export { init, captureException, captureRouterTransitionStart } from "@sentry/nextjs";
export { sentryOptions } from "./sentryOptions.ts";
