import { recordDbTiming } from "./dbTiming.ts";
import { optionalRead } from "./optionalRead.ts";
import type { Db } from "mongodb";

export type Connect = () => Promise<{ db: Db }>;
type Query<T> = (db: Db, maxTimeMS: number) => Promise<T>;
type CatalogOperation = "packages.count" | "packages.directory" | "packages.api" | "projects.list";

// Share only public reads waiting for the same connection. Close admission
// BEFORE dispatch so a request after a CMS edit can never join an old query.
// Distinct budgets get separate batches. No completed payload is cached.
// Time each physical read once rather than counting all waiting callers.
export function catalogRead<T>(operation: CatalogOperation, query: Query<T>) {
  const batches = new WeakMap<Connect, Map<number, Promise<T | null>>>();
  return (connect: Connect, timeoutMs: number) => {
    const group = batches.get(connect) ?? new Map<number, Promise<T | null>>();
    const active = group.get(timeoutMs);
    if (active) return active;
    batches.set(connect, group);
    const release = () => {
      if (group.get(timeoutMs) === pending) group.delete(timeoutMs);
    };
    const pending = readBatch(operation, connect, timeoutMs, query, release).finally(release);
    group.set(timeoutMs, pending);
    return pending;
  };
}

// Limit this request's wait without cancelling the shared Mongo connection.
// A slow connection may still serve the next request. Never start a late query.
async function readBatch<T>(
  operation: CatalogOperation,
  connect: Connect,
  timeoutMs: number,
  query: Query<T>,
  dispatch: () => void,
): Promise<T | null> {
  const start = performance.now();
  const deadline = start + timeoutMs;
  let connectedAt: number | undefined;
  return optionalRead("Public catalog read", timeoutMs, async (signal) => {
    const connection = await connect();
    dispatch();
    signal.throwIfAborted();
    connectedAt = performance.now();
    // The caller's timer still bounds pool checkout and network waits. Passing
    // its AbortSignal to the driver could destroy a shared socket mid-read.
    // Give MongoDB the remaining execution budget (zero would mean unlimited).
    const remaining = Math.ceil(deadline - performance.now());
    if (remaining <= 0) throw new DOMException("Catalog read deadline elapsed", "TimeoutError");
    try {
      return await query(connection.db, remaining);
    } catch (error) {
      // MongoDB MaxTimeMSExpired may arrive just before the local timer.
      if (error instanceof Error && "code" in error && error.code === 50) {
        throw new DOMException("Mongo execution deadline elapsed", "TimeoutError");
      }
      throw error;
    }
  }, outcome => {
    const end = performance.now();
    recordDbTiming({
      operation, outcome, elapsedMs: end - start,
      connectMs: (connectedAt ?? end) - start, budgetMs: timeoutMs,
    });
  });
}
