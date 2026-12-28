import { z } from "zod";
import { fail, type Report } from "./read.ts";
import { dataset, distinct, integer, key, margin, yards } from "./sportsInput.ts";

const weight = integer.pipe(z.int().min(0).max(100));
const game = z.strictObject({
  game: key, league: z.enum(["NFL", "CFB"]), secondsLeft: z.int().min(0).max(3600),
  margin, yardsToGoal: yards, outcome: z.enum(["win", "loss", "tie"]),
});
const input = z.strictObject({
  reference: key, marginWeight: weight, clockWeight: weight, fieldWeight: weight,
  dataset: dataset.pipe(z.array(game).min(2).max(1500)),
});

export const similarGames: Report = async params => {
  const q = input.parse(params);
  distinct(q.dataset.map(g => g.game));
  const total = q.marginWeight + q.clockWeight + q.fieldWeight;
  if (!total) fail("At least one weight must be positive.");
  const ref = q.dataset.find(g => g.game === q.reference);
  if (!ref || q.dataset.some(g => g.league !== ref.league)) fail("Use a reference and games from one league.");

  // Keep outcomes out of the distance and all tie breaks. Use a common integer
  // denominator (4,200 = 7 points × 60 seconds × 10 yards) when comparing paths.
  const outcomes = new Map(q.dataset.map(g => [g.game, g.outcome]));
  const matches = q.dataset.filter(g => g.game !== q.reference).map(g => {
    const marginGap = Math.abs(g.margin - ref.margin);
    const secondsGap = Math.abs(g.secondsLeft - ref.secondsLeft);
    const yardsGap = Math.abs(g.yardsToGoal - ref.yardsToGoal);
    const distance = 600 * q.marginWeight * marginGap + 70 * q.clockWeight * secondsGap + 420 * q.fieldWeight * yardsGap;
    return { id: g.game, distance, marginGap, secondsGap, yardsGap };
  }).sort((a, b) => a.distance - b.distance || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return [{ title: ref.league + " games closest to " + q.reference,
    note: "Weighted mean of absolute gaps measured in touchdowns (7 points), minutes and 10-yard intervals. Outcomes refer to the offense at that moment.",
    rows: matches.map((m, i) => ({
      Rank: i + 1, Game: m.id, Distance: +(m.distance / (4200 * total)).toFixed(7),
      "Margin gap": m.marginGap, "Seconds gap": m.secondsGap, "Yards gap": m.yardsGap,
      Outcome: outcomes.get(m.id)!,
    })) }];
};
