import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key, wildcard } from "./sportsInput.ts";

const age = z.int().min(0).max(100);
const year = z.int().min(1900).max(2100);
const kind = z.enum(["Player", "Team"]);
const entry = z.strictObject({
  kind, id: key, season: year, age: age.nullable(), position: key.nullable(), role: key.nullable(),
  competition: key, conference: key, minutes: z.number().min(0).max(100000), value: z.number().min(-1e8).max(1e8),
}).refine(r => r.kind === "Team" || (r.age !== null && r.position !== null && r.role !== null));
const form = z.strictObject({
  kind, metric: key, season: integer.pipe(year), minAge: integer.pipe(age), maxAge: integer.pipe(age),
  minMinutes: integer.pipe(z.int().min(0)), competition: wildcard, conference: wildcard,
  position: wildcard, role: wildcard, dataset: dataset.pipe(z.array(entry).max(1500)),
});

export const benchmarks: Report = async params => {
  const q = form.parse(params);
  if (q.minAge > q.maxAge) fail("Check the age range.");
  distinct(q.dataset.map(r => [r.kind, r.season, r.id].join("/")));
  const rows = q.dataset.filter(r => r.kind === q.kind && r.season === q.season &&
    r.minutes >= q.minMinutes && (r.age === null ? q.minAge === 0 && q.maxAge === 100 : r.age >= q.minAge && r.age <= q.maxAge)
    && (["position", "role", "competition", "conference"] as const).every(f => q[f] === "*" || r[f] === q[f]));
  const n = rows.length;
  if (!n) return [{ title: q.metric, rows: [], note: "Sample size 0. Broaden the filters." }];
  const mean = rows.reduce((s, r) => s + r.value, 0) / n;
  const sd = Math.sqrt(rows.reduce((s, r) => s + (r.value - mean) ** 2, 0) / n);
  const scores = new Map<number, number>();
  rows.sort((a, b) => a.value - b.value);
  for (let i = 0; i < n;) {
    let end = i + 1;
    while (end < n && rows[end].value === rows[i].value) end++;
    scores.set(rows[i].value, round(50 * (i + end) / n));
    i = end;
  }
  const flat = scores.size === 1 || sd === 0;
  return [{ title: q.season + " · " + q.metric + " · n = " + n,
    note: (n < 5 ? "Small sample. Interpret cautiously. " : "") + (flat
      ? "All values match. Percentiles and standard scores are suppressed."
      : "Percentile counts lower values plus half of ties. Standard scores use the population standard deviation."),
    rows: rows.map(r => ({ ID: r.id, Value: r.value, Minutes: r.minutes, Sample: n,
      Percentile: flat ? null : scores.get(r.value), "Standard score": flat ? null : round((r.value - mean) / sd) })) }];
};
