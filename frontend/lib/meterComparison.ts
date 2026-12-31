import { z } from "zod";
import { evidenceUrl } from "./pilotReadiness.ts";

const end = z.iso.datetime({ precision: 0 });
const calls = z.int().min(0).max(1_000_000_000);
const sample = z.strictObject({
  start: end, intervalSeconds: z.int().min(1).max(86400),
  intervals: z.int().min(1).max(1500),
  independentSource: z.enum(["client", "gateway"]),
  independent: z.array(z.strictObject({ end, attempts: calls, unbilled: calls })
    .refine(x => x.unbilled <= x.attempts)).max(1500),
  meter: z.array(z.strictObject({ end, charged: calls })).max(1500),
  evidence: evidenceUrl.optional(),
});

// Bucket both instruments independently. Missing reports must never become zero calls.
export function meterComparison(input: unknown, now = Date.now()) {
  const data = sample.parse(input);
  const start = Date.parse(data.start), step = data.intervalSeconds * 1000;
  const finish = start + step * data.intervals;
  if (!Number.isFinite(now) || finish > now) throw Error("Incomplete window");
  function index<T extends { end: string }>(rows: T[]) {
    const byTime = new Map<number, T>();
    for (const row of rows) {
      const at = Date.parse(row.end);
      if (at <= start || at > finish || (at - start) % step || byTime.has(at)) {
        throw Error("Duplicate, out-of-window or unaligned sample");
      }
      byTime.set(at, row);
    }
    return byTime;
  }
  const independent = index(data.independent), meter = index(data.meter);
  const windows = Array.from({ length: data.intervals }, (_, i) => {
    const at = start + (i + 1) * step;
    const other = independent.get(at);
    const expected = other ? other.attempts - other.unbilled : null;
    const actual = meter.get(at)?.charged ?? null;
    return {
      end: new Date(at).toISOString().replace(".000Z", "Z"),
      expected, metered: actual,
      difference: actual === null || expected === null ? null : actual - expected,
    };
  });
  const missing = windows.filter(w => w.difference === null).length;
  const mismatches = windows.filter(w => w.difference !== null && w.difference !== 0);
  const counted = data.independent.reduce((sum, w) => sum + w.attempts - w.unbilled, 0);
  const charged = data.meter.reduce((sum, w) => sum + w.charged, 0);
  const reasons = [
    missing && "Unpaired intervals", mismatches.length && "Meter discrepancy",
    !counted && "No billable calls", !data.evidence && "Missing evidence link",
  ].filter(Boolean);
  return {
    start: data.start, intervalSeconds: data.intervalSeconds, source: data.independentSource,
    windows, missing, mismatches: mismatches.length, firstMismatch: mismatches[0]?.end ?? null,
    totals: missing ? null : { counted, charged, difference: charged - counted },
    reasons,
    usage: reasons.length ? null : {
      evidence: data.evidence, metered: charged, independentlyCounted: counted,
      independentSource: data.independentSource, sameWindow: true,
    },
  };
}
