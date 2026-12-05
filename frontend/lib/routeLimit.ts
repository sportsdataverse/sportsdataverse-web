import type { Db } from "mongodb";
import { allowRequest, ensureRateLimitIndex, type RateLimitOpts } from "./rateLimit.ts";

/** Per-route limits; keys are `<route>:<who>`. */
export const LIMITS = {
  /** one page's view counter, per IP: a reload loop can't inflate it */
  views: { limit: 5, windowSec: 3600 },
  /** a member issuing or rotating their own key */
  keys: { limit: 10, windowSec: 3600 },
  /** an org owner issuing, rotating or revoking someone else's key */
  keysFor: { limit: 30, windowSec: 3600 },
  /** member query passthrough (run, tables, meta) */
  query: { limit: 300, windowSec: 300 },
  /** telemetry batches (one per 10 events or tab hide) */
  beacon: { limit: 60, windowSec: 60 },
} satisfies Record<string, Omit<RateLimitOpts, "now">>;

let indexReady: Promise<void> | null = null;

async function defaultDb(): Promise<Db> {
  // lazy: lib/mongodb throws at import when MONGODB_URI is unset (e.g. at build)
  const { connectToDatabase } = await import("./mongodb.ts");
  return (await connectToDatabase()).db;
}

/**
 * A ready 429 when `key` is over its window, else null. Fails open, with a
 * log line, when Mongo is unreachable: a limiter outage must not take the
 * route down with it.
 */
export async function rateLimited(
  key: string,
  opts: RateLimitOpts,
  getDb: () => Promise<Db> = defaultDb
): Promise<Response | null> {
  try {
    const db = await getDb();
    indexReady ??= ensureRateLimitIndex(db).catch((e) => {
      indexReady = null;
      throw e;
    });
    await indexReady;
    const rl = await allowRequest(db, key, opts);
    if (rl.allowed) return null;
    return Response.json(
      { success: false, message: "Too many requests. Try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  } catch (e) {
    console.warn(`rate limiter unavailable (${key.split(":")[0]}): ${(e as Error).message}`);
    return null;
  }
}

/** First hop of `x-forwarded-for` (Vercel sets it), as the join route does. */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
