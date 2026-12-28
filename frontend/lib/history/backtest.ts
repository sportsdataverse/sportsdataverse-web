import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key, wildcard } from "./sportsInput.ts";

const value = z.number().min(-1e8).max(1e8);
const instant = z.iso.datetime().transform(Date.parse);
const revision = z.strictObject({
  at: instant, estimate: value, baseline: value,
  interval: z.tuple([value, value]).refine(([lo, hi]) => lo <= hi).optional(),
});
const year = z.int().min(1900).max(2100);
const archive = z.strictObject({
  id: key, season: year, conference: key, opponent: key, actual: value,
  start: instant, cutoff: instant, revisions: z.array(revision).min(1).max(50),
}).refine(g => g.cutoff < g.start);
const input = z.strictObject({
  model: key, trained: integer.pipe(year), season: integer.pipe(year),
  target: z.enum(["Probability", "Score", "Rank", "Custom"]), conference: wildcard, opponent: wildcard,
  dataset: dataset.pipe(z.array(archive).max(1000)),
});

type Trial = z.infer<typeof revision> & { actual: number; opponent: string; conference: string };
function metrics(trials: Trial[], field: "estimate" | "baseline", probability: boolean) {
  const n = trials.length;
  const errors = trials.map(t => t[field] - t.actual);
  const mse = errors.reduce((s, e) => s + e * e, 0) / n;
  const bands = field === "estimate" ? trials.filter(t => t.interval) : [];
  const covered = bands.filter(t => t.interval![0] <= t.actual && t.actual <= t.interval![1]).length;
  const loss = probability && n ? trials.reduce((s, t) => {
    const p = Math.min(1 - 1e-12, Math.max(1e-12, t[field]));
    return s - Math.log(t.actual ? p : 1 - p);
  }, 0) / n : null;
  return {
    Sample: n, MAE: n ? round(errors.reduce((s, e) => s + Math.abs(e), 0) / n) : null,
    RMSE: n ? round(Math.sqrt(mse)) : null, Brier: probability && n ? round(mse) : null,
    "Log loss": loss === null ? null : round(loss), Intervals: bands.length,
    "Covered %": bands.length ? round(100 * covered / bands.length) : null,
  };
}

export const backtest: Report = async params => {
  const q = input.parse(params);
  if (q.trained >= q.season) fail("Choose a season after training ended.");
  distinct(q.dataset.map(g => g.season + "/" + g.id));
  const probability = q.target === "Probability";
  const selected = q.dataset.filter(g => g.season === q.season &&
    (q.conference === "*" || q.conference === g.conference) && (q.opponent === "*" || q.opponent === g.opponent));
  const trials = selected.flatMap(g => {
    distinct(g.revisions.map(r => String(r.at)));
    const latest = g.revisions.filter(r => r.at <= g.cutoff).sort((a, b) => b.at - a.at)[0];
    if (!latest) return [];
    if (probability && (![0, 1].includes(g.actual) ||
      [latest.estimate, latest.baseline].some(v => v < 0 || v > 1))) fail("Use probabilities and binary outcomes.");
    if (q.target === "Rank" && (!Number.isInteger(g.actual) || Math.min(g.actual, latest.estimate, latest.baseline) < 1))
      fail("Use positive ranks starting at one.");
    return [{ ...latest, actual: g.actual, conference: g.conference, opponent: g.opponent }];
  });
  const segment = (label: string, group: Trial[]) => [
    { Segment: label, Source: "Model", ...metrics(group, "estimate", probability) },
    { Segment: label, Source: "Baseline", ...metrics(group, "baseline", probability) },
  ];
  const rows = segment("Overall", trials);
  for (const field of ["conference", "opponent"] as const) {
    const groups = new Map<string, Trial[]>();
    for (const game of selected) if (!groups.has(game[field])) groups.set(game[field], []);
    for (const trial of trials) groups.get(trial[field])!.push(trial);
    for (const [name, group] of groups) rows.push(...segment(field + " · " + name, group));
  }
  const calibration = Array.from({ length: 10 }, (_, i) => {
    const bin = trials.filter(t => Math.min(9, Math.floor(t.estimate * 10)) === i);
    return { "Lower %": i * 10, Sample: bin.length,
      "Predicted %": bin.length ? round(100 * bin.reduce((s, t) => s + t.estimate, 0) / bin.length) : null,
      "Observed %": bin.length ? round(100 * bin.reduce((s, t) => s + t.actual, 0) / bin.length) : null };
  });
  return [{ title: q.model + " · " + q.season + " · " + q.target, rows,
    note: (trials.length ? "" : "No eligible predictions. ") + (selected.length - trials.length) +
      " records lack an as-of estimate. Zero-sample groups have no metrics. Log loss clips probabilities to 10⁻¹² from each endpoint." },
    ...(probability ? [{ title: "Model calibration", note: "Ten-point probability bands include their lower edge. The final band includes 100%.", rows: calibration }] : [])];
};
