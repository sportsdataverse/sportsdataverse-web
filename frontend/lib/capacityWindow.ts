import { z } from "zod";
import { evidenceUrl } from "./pilotReadiness.ts";

const utc = z.iso.datetime({ precision: 0 });
const count = z.int().min(0).max(1_000_000_000);
const run = z.strictObject({
  rollout: utc, alerts: z.array(utc).min(1).max(100), intervalSeconds: z.int().min(1).max(900),
  threshold: z.strictObject({ unit: z.literal("connections"), value: z.int().positive() }).nullable(),
  servers: z.int().min(1).max(100),
  consumers: z.array(z.enum(["web","api","preview","worker","unknown","other"])).max(12),
  buckets: z.array(z.strictObject({
    end: utc, maxima: z.array(count).min(1).max(100), production: count, preview: count,
    pilot: count,
  })).min(1).max(10000),
  limit: z.int().positive(), evidence: evidenceUrl.optional(),
});

// Take the final uninterrupted half-hour (rounded up to whole buckets).
// Require a baseline of the same size directly before deployment.
export function capacityWindow(input: unknown, now: number) {
  const data = run.parse(input);
  const step = data.intervalSeconds * 1000;
  const size = Math.ceil(1800000 / step);
  const rollout = Date.parse(data.rollout);
  if (!Number.isSafeInteger(now) || rollout > now || data.alerts.some(t => Date.parse(t) > now)) {
    throw Error("Future observation");
  }
  const rows = data.buckets.toSorted((a, b) => Date.parse(a.end) - Date.parse(b.end));
  for (const [i, row] of rows.entries()) {
    const at = Date.parse(row.end);
    const distance = i ? at - Date.parse(rows[i - 1].end) : step;
    if (at > now || row.maxima.length !== data.servers || row.pilot > row.production ||
        row.maxima.some(n => n > data.limit) || distance < step || distance % step) {
      throw Error("Invalid observation or sampling grid");
    }
  }
  const baseline = rows.filter(b => Date.parse(b.end) <= rollout).slice(-size);
  const after = rows.filter(b => Date.parse(b.end) - step >= rollout);
  const pilot = after.slice(-size);
  const contiguous = (window: typeof rows) => window.length === size &&
    Date.parse(window[size - 1].end) - Date.parse(window[0].end) === (size - 1) * step;
  const complete = contiguous(baseline) && contiguous(pilot) &&
    rollout - Date.parse(baseline[size - 1].end) < step;
  const sum = (window: typeof rows, field: "pilot" | "production" | "preview") =>
    window.reduce((total, b) => total + b[field], 0);
  const load = (window: typeof rows) => ({
    production: sum(window, "production"), preview: sum(window, "preview"), pilot: sum(window, "pilot"),
  });
  const before = load(baseline), current = load(pilot);
  const comparable = complete && before.production > 0 &&
    (["production", "preview"] as const).every(k => Math.abs(current[k] - before[k]) * 10 <= before[k]);
  const peakByServer = pilot.length ? Array.from({ length: data.servers }, (_, i) =>
    Math.max(...pilot.map(row => row.maxima[i]))) : [];
  return { data, complete, before, current, comparable, peakByServer,
    coveredSeconds: contiguous(pilot) ? pilot.length * data.intervalSeconds : 0,
    activeIntervals: pilot.filter(row => row.pilot > 0).length,
    start: pilot.length ? new Date(Date.parse(pilot[0].end) - step).toISOString() : null,
    end: pilot.at(-1)?.end ?? null };
}
