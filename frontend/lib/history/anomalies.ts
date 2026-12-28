import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key, wildcard } from "./sportsInput.ts";

const entry = z.strictObject({
  id: key, competition: key, position: key, date: z.iso.date(), attempts: z.int().min(0).max(10000000),
  value: z.number().min(-1e8).max(1e8).nullable(),
});
const form = z.strictObject({
  competition: key, position: wildcard, metric: key, from: z.iso.date(), to: z.iso.date(),
  minimum: integer.pipe(z.int().positive()), floor: integer.pipe(z.int().min(5).max(1500)),
  dataset: dataset.pipe(z.array(entry).max(1500)),
});

export const anomalies: Report = async params => {
  const q = form.parse(params);
  if (q.from > q.to) fail("Start date must come before or match the end date.");
  const pool = q.dataset.filter(r => r.date >= q.from && r.date <= q.to &&
    r.competition === q.competition && (q.position === "*" || q.position === r.position));
  distinct(pool.map(r => r.id));
  const known = pool.flatMap(r => r.value === null ? [] : [{ ...r, value: r.value }]);
  const eligible = known.filter(r => r.attempts >= q.minimum)
    .sort((a, b) => a.value - b.value || a.id.localeCompare(b.id));
  const n = eligible.length;
  const filters = q.metric + " · " + q.competition + " · Position " + q.position + " · " + q.from + " to " + q.to +
    " · At least " + q.minimum + " attempts and " + q.floor + " observations";
  const title = q.metric + " · " + q.from + " to " + q.to;
  const coverage = n + " included, " + (pool.length - known.length) + " missing and " +
    (known.length - n) + " below the attempt minimum. ";
  if (n < q.floor) return [{ title, rows: [], note: coverage + "Results withheld. " + filters }];
  const mean = eligible.reduce((sum, r) => sum + r.value, 0) / n;
  const sd = Math.sqrt(eligible.reduce((sum, r) => sum + (r.value - mean) ** 2, 0) / n);
  const flat = eligible[0].value === eligible[n - 1].value || sd === 0;
  // Use the same midrank convention as the benchmark report.
  const percentile = new Map<number, number>();
  for (let i = 0; i < n;) {
    let end = i + 1;
    while (end < n && eligible[end].value === eligible[i].value) end++;
    percentile.set(eligible[i].value, round(50 * (i + end) / n));
    i = end;
  }
  const ranked = eligible.map(r => ({ ...r, z: flat ? 0 : (r.value - mean) / sd }))
    .sort((a, b) => Math.abs(b.z) - Math.abs(a.z) || a.id.localeCompare(b.id));
  return [{
    title, note: coverage + "Each observation counts once. Percentiles include half of ties. " + (flat
      ? "No variation to compare."
      : "Flags mark values at least two population standard deviations from the mean. Treat them as leads to verify."),
    rows: ranked.map(r => ({
      ID: r.id, Date: r.date, Value: r.value, Attempts: r.attempts, Percentile: flat ? null : percentile.get(r.value),
      "Standard score": flat ? null : round(r.z), Flag: Math.abs(r.z) >= 2 ? (r.z > 0 ? "High" : "Low") : null,
      Cohort: filters,
    })),
    plot: { x: "Ascending observation", y: "Value", label: q.metric + " · Eligible distribution",
      points: eligible.map((r, i) => ({ x: i + 1, y: r.value, name: r.id })) },
  }];
};
