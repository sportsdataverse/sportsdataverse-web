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
  /** tier changes, suspends and hold releases by one staff login (/platform/staff) */
  staffTier: { limit: 60, windowSec: 3600 },
  /** feedback from one signed-in owner (sdv-db caps it again: 10 an hour, 30 a day) */
  feedback: { limit: 10, windowSec: 3600 },
  /** feedback from one IP, whoever is signed in (loose: a campus shares one NAT) */
  feedbackIp: { limit: 60, windowSec: 3600 },
  /** /account key issues and revokes by one signed-in owner (sdv-db caps active keys by plan) */
  accountKeys: { limit: 20, windowSec: 3600 },
  /** the same, from one IP whoever is signed in */
  accountKeysIp: { limit: 60, windowSec: 3600 },
  /** /account password changes by one signed-in owner (sdv-db also counts wrong passwords) */
  accountPassword: { limit: 10, windowSec: 3600 },
  /** "sign out everywhere": its own budget, so wrong-password guesses can't lock the owner out of it */
  accountSessions: { limit: 20, windowSec: 3600 },
  /** display-name saves by one signed-in owner */
  accountProfile: { limit: 30, windowSec: 3600 },
  /** data exports and deletion tries by one signed-in owner (an export asks Stripe) */
  accountData: { limit: 10, windowSec: 3600 },
  accountDelete: { limit: 5, windowSec: 3600 },
  /** telemetry batches (one per 10 events or tab hide) */
  beacon: { limit: 60, windowSec: 60 },
  /** a signed-in account opening a checkout or the billing portal */
  billing: { limit: 20, windowSec: 3600 },
} satisfies Record<string, Omit<RateLimitOpts, "now">>;

let indexReady: Promise<void> | null = null;

async function defaultDb(): Promise<Db> {
  // lazy: lib/mongodb throws at import when MONGODB_URI is unset (e.g. at build)
  const { connectToDatabase } = await import("./mongodb.ts");
  return (await connectToDatabase()).db;
}

/** Longest the limiter may hold a request; the driver's own connect timeout is 30s. */
const LIMITER_BUDGET_MS = 1500;

/**
 * A ready 429 when `key` is over its window, else null. Fails open, with a
 * log line, when Mongo is unreachable or slower than `budgetMs`: a limiter
 * outage must not take the route down with it.
 */
export async function rateLimited(
  key: string,
  opts: RateLimitOpts,
  getDb: () => Promise<Db> = defaultDb,
  budgetMs = LIMITER_BUDGET_MS
): Promise<Response | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`rate limiter timed out (${key.split(":")[0]})`);
      resolve(null);
    }, budgetMs);
  });
  try {
    return await Promise.race([check(key, opts, getDb), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function check(key: string, opts: RateLimitOpts, getDb: () => Promise<Db>): Promise<Response | null> {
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

/**
 * Who a member's bucket belongs to: their login, else their IP. A member
 * session can briefly lack a login (a failed backfill in lib/auth.ts), and
 * those sessions must not all share one bucket.
 */
export function memberSubject(login: string | null | undefined, req: Request): string {
  return login ? login : `ip:${clientIp(req)}`;
}

/** First hop of `x-forwarded-for` (Vercel sets it), as the join route does. */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}
