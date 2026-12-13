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
