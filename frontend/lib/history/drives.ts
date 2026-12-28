import { z } from "zod";
import { fail, type Report } from "./read.ts";
import { dataset, distinct, integer, key, margin, period, seconds, wildcard, yards } from "./sportsInput.ts";

const snap = z.strictObject({
  id: key, order: z.int().positive(), period, seconds, margin, yardsToGoal: yards,
  play: z.string().trim().min(1).max(300),
});
const input = z.strictObject({
  offense: wildcard, period: z.union([z.literal("*"), integer.pipe(period)]),
  minYards: integer.pipe(yards), maxYards: integer.pipe(yards),
  minSeconds: integer.pipe(seconds), maxSeconds: integer.pipe(seconds),
  minMargin: integer.pipe(margin), maxMargin: integer.pipe(margin),
  dataset: dataset.pipe(z.array(z.strictObject({
    game: key, drive: key, offense: key, complete: z.boolean(), result: key,
    snaps: z.array(snap).min(1).max(100),
  })).min(1).max(500)),
});

export const drives: Report = async params => {
  const q = input.parse(params);
  if (q.minYards > q.maxYards || q.minMargin > q.maxMargin || q.minSeconds > q.maxSeconds)
    fail("Enter the smaller value first for each range.");
  distinct(q.dataset.map(d => d.game + "/" + d.drive));
  distinct(q.dataset.flatMap(d => d.snaps.map(p => d.game + "/" + p.id)));
  const matches = q.dataset.flatMap(d => {
    if (!d.complete) return [];
    distinct(d.snaps.map(s => String(s.order)));
    const snaps = d.snaps.sort((a, b) => a.order - b.order);
    const start = snaps[0];
    if ((q.offense !== "*" && q.offense !== d.offense) || (q.period !== "*" && q.period !== start.period)
      || start.yardsToGoal < q.minYards || start.yardsToGoal > q.maxYards
      || start.seconds < q.minSeconds || start.seconds > q.maxSeconds
      || start.margin < q.minMargin || start.margin > q.maxMargin) return [];
    return [{
      row: { Game: d.game, Drive: d.drive, Offense: d.offense, Period: start.period, Seconds: start.seconds,
        "Yards to goal": start.yardsToGoal, Margin: start.margin, Snaps: snaps.length, Result: d.result },
      sequence: { label: d.game + " / " + d.drive + " · Ordered snaps",
        plays: snaps.map(s => [s.id, "P" + s.period, s.seconds + "s left", s.yardsToGoal + " to goal", s.play].join(" · ")) },
    }];
  });
  return [{ title: "Completed drives", rows: matches.map(m => m.row), sequences: matches.map(m => m.sequence) }];
};
