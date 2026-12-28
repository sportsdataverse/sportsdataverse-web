import type { Usage } from "./accountKeys.ts";
import { fmtCalls } from "./tiers.ts";

const DAY = 86_400_000;
const count = (n: unknown): n is number => Number.isSafeInteger(n) && Number(n) >= 0;
const date = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Only account totals cross the server/client boundary. Never spread a Usage object here. */
export function usageSnapshot(u: Usage, owner: string, now = Date.now()) {
  if (!owner || u.owner !== owner || u.metered !== true || !count(u.quota) || !count(u.used)) return null;
  const left = Math.max(0, u.quota - u.used);
  if (u.remaining !== left || !count(now)) return null;

  const today = new Date(now);
  if (!Number.isFinite(today.getTime())) return null;
  const start = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1);
  const reset = Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1);
  if (u.period !== date(now).slice(0, 7) || typeof u.reset_at !== "string" ||
      !/^\d{4}-\d\d-01T00:00:00(?:\.0+)?(?:Z|\+00:00)$/.test(u.reset_at) || Date.parse(u.reset_at) !== reset) return null;

  const elapsed = now - start;
  const days = Math.ceil((reset - now) / DAY); // Includes today's remaining hours.
  const pace = elapsed >= DAY && left > 0 ? projectUsage(u.used, u.quota, start, elapsed, reset) : null;
  return {
    used: u.used, quota: u.quota, left, excess: Math.max(0, u.used - u.quota),
    rate: count(u.rate_per_min) && u.rate_per_min > 0 ? u.rate_per_min : null,
    asOf: today.toISOString().slice(0, 16).replace("T", " "),
    reset: date(reset),
    minutesLeft: Math.ceil((reset - now) / 60_000),
    days, daily: Math.floor(left / days), pace,
  };
}
export type Snapshot = NonNullable<ReturnType<typeof usageSnapshot>>;

function projectUsage(used: number, quota: number, start: number, elapsed: number, reset: number) {
  const projected = Math.round(used * ((reset - start) / elapsed));
  if (!Number.isSafeInteger(projected)) return null;
  // Rounding projected calls can hide a limit reached shortly before reset.
  const crossing = used > 0 ? start + elapsed * (quota / used) : null;
  return {
    perDay: Number((used / (elapsed / DAY)).toFixed(2)),
    projected,
    runsOut: crossing !== null && crossing < reset ? date(crossing) : null,
  };
}

export type Job = { runs: number; pages: number; days: number };

/** Budget only the proposed job, with every day's runs in one minute for a conservative peak. */
export function jobEstimate(s: Snapshot, job: Job) {
  const { runs, pages, days } = job;
  if (![runs, pages, days].every(n => count(n) && n > 0) || days > s.days) return null;
  const peak = runs * pages;
  const calls = peak * days;
  if (!Number.isSafeInteger(calls)) return null;
  const affordable = Math.floor(s.left / pages);
  const dailyRuns = Math.floor(affordable / days);
  const maxRuns = s.rate === null ? dailyRuns : Math.min(dailyRuns, Math.floor(s.rate / pages));
  return {
    calls, peak, affordable, maxRuns,
    shortfall: Math.max(0, calls - s.left),
    burst: s.rate === null ? null : peak > s.rate,
  };
}

export function jobSummary(s: Snapshot, job: Job, result: NonNullable<ReturnType<typeof jobEstimate>>) {
  const f = fmtCalls;
  return [
    `API usage at ${s.asOf} UTC. ${f(s.left)} calls left until ${s.reset} 00:00 UTC.`,
    `${f(job.runs)} runs/day × ${f(job.pages)} pages/run × ${job.days} days = ${f(result.calls)} calls at one call per page.`,
    result.shortfall ? `Short by ${f(result.shortfall)} calls.` : `${f(s.left - result.calls)} calls left after this job.`,
    `One-minute peak of ${f(result.peak)} calls. ` + (s.rate === null
      ? "Rate limit unknown." : `${result.burst ? "Above" : "Within"} the ${f(s.rate)} calls/minute limit.`),
    "Estimate only. Excludes other traffic, retries and key limits.",
  ].join("\n");
}
