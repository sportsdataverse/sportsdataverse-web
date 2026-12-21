const windowMs = 90 * 60_000;

// GitHub returns newest first. Select before testing success so a recent
// failure cannot be hidden by two older successes. Reruns retain created_at.
export function catalogSchedule(runs, now = Date.now()) {
  if (!Array.isArray(runs)) throw new Error("Invalid GitHub run history");
  const latest = runs.filter(run => run.event === "schedule" && run.status === "completed").slice(0, 2);
  const times = latest.map(run => Date.parse(run.created_at));
  if (latest.some(run => !run.id || !run.conclusion) ||
      new Set(latest.map(run => run.id)).size !== latest.length ||
      times.some(time => !Number.isFinite(time) || time > now)) {
    throw new Error("Invalid scheduled run metadata");
  }

  const fresh = times.filter(time => now - time <= windowMs).length;
  const failed = latest.some(run => run.conclusion !== "success");
  return { latest, fresh, failed, healthy: fresh === 2 && !failed };
}
