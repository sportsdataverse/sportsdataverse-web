import { z } from "zod";
import { publicCharts } from "./publicCharts.ts";

export const schedule = z.strictObject({
  cadence: z.enum(["daily", "weekly"]), weekday: z.coerce.number().int().min(0).max(6),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  zone: z.string().trim().min(1).max(100), format: z.enum(["csv", "parquet"]),
});
export type Schedule = z.infer<typeof schedule>;

const day = 86400000;

// Calendar days, not 24-hour intervals. Skip nonexistent wall times and run
// only on the first occurrence of a repeated local time.
export function nextRun(plan: Schedule, after: number) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: plan.zone, year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", hourCycle: "h23",
  });
  const wall = (at: number) => {
    const p = Object.fromEntries(formatter.formatToParts(at).map(x => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  const [hour, minute] = plan.time.split(":").map(Number);
  const firstDay = Math.floor(wall(after) / day) * day;
  for (let d = 0; d <= 14; d++) {
    const target = firstDay + d * day + (hour * 60 + minute) * 60000;
    if (plan.cadence === "weekly" && new Date(target).getUTCDay() !== plan.weekday) continue;
    const candidates = [target - day, target, target + day]
      .map(sample => target - (wall(sample) - sample))
      .filter(at => wall(at) === target);
    const first = Math.min(...candidates);
    if (Number.isFinite(first) && first > after) return first;
  }
  throw new Error("Choose another local time.");
}

export const recovery = {
  ready: "Preview ready",
  revoked: "Email revoked. Verify your destination before retrying.",
  quota: "Quota exhausted. Retry after the monthly allowance resets.",
  failed: "File generation failed. Retry the preview or choose CSV.",
};

export type ReportRun = { run: "manual" | "scheduled"; at: number; status: keyof typeof recovery };
export type ScheduleState = {
  plan: Schedule; next: number; paused: boolean; history: ReportRun[];
};

export function recordRun(current: ScheduleState, run: ReportRun): ScheduleState {
  const scheduled = run.run === "scheduled";
  if (scheduled && (current.paused || run.at !== current.next)) return current;
  return {
    ...current, next: scheduled ? nextRun(current.plan, current.next) : current.next,
    history: [run, ...current.history].slice(0, 20),
  };
}

export const sample = publicCharts[1].rows.map(([team, rebounds]) => ({
  season: 2025, team, rebounds,
}));
export const lifetime = 300000;
