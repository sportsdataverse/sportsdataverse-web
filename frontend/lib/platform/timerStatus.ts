/** The ops page's badge for a timer's last run, from its service's systemd `Result`.
 *
 *  `exec-condition` is a run its `ExecCondition=` skipped on purpose (sdv-db's ingest
 *  units keep out of Game on Paper's Saturday peak this way, NM-0084): a gray
 *  "skipped" badge (StatusBadge's neutral tone), not a red "failed" one. */
export function timerResultBadge(
  result: string | null | undefined
): "ok" | "skipped" | "failed" | "unknown" {
  if (result === "success") return "ok";
  if (result === "exec-condition") return "skipped";
  return result ? "failed" : "unknown";
}

/** A heartbeat older than this is flagged stale (the droplet cron is daily). */
const STALE_AFTER_MS = 26 * 60 * 60 * 1000;

/** The Database page's badge for a warehouse heartbeat. `now` is an argument because the page is rendered twice
 *  (server, then hydration): with a clock read in each, a heartbeat crossing 26 h between them reads "ok" in one
 *  and "stale" in the other, and React throws #418. */
export function heartbeatBadge(status: { ok: boolean; collected_at: string }, now: number): "ok" | "stale" | "failed" {
  if (!status.ok) return "failed";
  const age = now - Date.parse(status.collected_at);
  return Number.isNaN(age) || age > STALE_AFTER_MS ? "stale" : "ok";
}
