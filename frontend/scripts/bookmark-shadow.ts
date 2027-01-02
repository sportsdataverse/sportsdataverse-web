/** Local rehearsal only. The caller passes an independently verified roster
 * and its already-served source response. Never await an observer to serve it. */
import { isDeepStrictEqual } from "node:util";
import type { BookmarkDoc } from "../lib/platform/schemas.ts";
import { mappedId, saved } from "./bookmark-copy.ts";

type Binding = { legacy: string; actor: string; approved: boolean; erased: boolean };
type Reader = (actor: string, signal: AbortSignal) => Promise<BookmarkDoc[]>;

export function shadowObserver(roster: Binding[], read: Reader, budgetMs = 100, concurrency = 2) {
  if (!Number.isSafeInteger(budgetMs) || budgetMs < 1 || budgetMs > 1000 ||
      !Number.isSafeInteger(concurrency) || concurrency < 1 || concurrency > 8)
    throw new Error("Invalid shadow bounds");
  const allowed = new Map<string, string>();
  const actors = new Set<string>();
  const owners = new Set<string>();
  for (const row of roster) {
    if (!/^source-[a-f0-9]{24}$/.test(row.legacy) || !/^fixture-[a-f0-9]{32}$/.test(row.actor) ||
        actors.has(row.actor) || owners.has(row.legacy)) throw new Error("Invalid synthetic binding");
    actors.add(row.actor);
    owners.add(row.legacy);
    if (row.approved === true && row.erased === false) allowed.set(row.legacy, row.actor);
  }

  const pending = new Map<AbortController, string>();
  const counts = { skipped: 0, busy: 0, matches: 0, differences: 0, failures: 0, late: 0 };
  return {
    revoke(owner: string) {
      allowed.delete(owner);
      for (const [controller, subject] of pending) {
        if (owner === subject && !controller.signal.aborted) {
          counts.skipped++;
          controller.abort();
        }
      }
    },
    observe(owner: string, visible: BookmarkDoc[]) {
      const actor = allowed.get(owner);
      if (!actor) { counts.skipped++; return; }
      if (pending.size >= concurrency) { counts.busy++; return; }
      const controller = new AbortController();
      pending.set(controller, owner);
      const deadline = performance.now() + budgetMs;
      function expired() {
        if (!controller.signal.aborted) {
          counts.late++;
          controller.abort();
        }
      }
      const timer = setTimeout(expired, budgetMs);
      // Even an adapter ignoring cancellation retains its slot until completion.
      setImmediate(async () => {
        try {
          if (controller.signal.aborted) return;
          if (performance.now() >= deadline) return expired();
          if (visible.length > 200) throw new Error();
          const expected = visible.map(row => {
            if (row.owner !== owner) throw new Error();
            const parsed = saved.parse({ ...row, owner: actor });
            return { ...parsed, _id: mappedId(parsed._id) };
          });
          if (performance.now() >= deadline) return expired();
          const actual = await read(actor, controller.signal);
          if (performance.now() >= deadline) return expired();
          if (controller.signal.aborted) return;
          if (isDeepStrictEqual(actual, expected)) counts.matches++;
          else counts.differences++;
        } catch {
          if (!controller.signal.aborted) counts.failures++;
        } finally {
          clearTimeout(timer);
          pending.delete(controller);
        }
      });
    },
    counts: () => ({ ...counts, active: pending.size, trafficAuthorized: false }),
  };
}
