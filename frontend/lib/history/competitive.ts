import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key, margin } from "./sportsInput.ts";

const pct = z.number().min(0).max(100);
const clock = z.int().min(0).max(3600);
const play = z.strictObject({
  game: key, id: key, margin, seconds: clock, winPct: pct.nullable(), points: z.int().min(0).max(10),
});
const form = z.strictObject({
  clock: integer.pipe(clock), cap: integer.pipe(z.int().min(0).max(200)),
  low: integer.pipe(pct), high: integer.pipe(pct), dataset: dataset.pipe(z.array(play).max(2000)),
});

export const competitive: Report = async params => {
  const q = form.parse(params);
  if (q.low > q.high) fail("Enter a probability range in ascending order.");
  distinct(q.dataset.map(p => p.game + "/" + p.id));
  const rows = q.dataset.map(p => {
    const reason = p.seconds > q.clock ? "Early" : p.winPct === null ? "Missing probability"
      : Math.abs(p.margin) > q.cap ? "Margin" : p.winPct < q.low || p.winPct > q.high ? "Probability" : "Competitive";
    return { Game: p.game, Play: p.id, Seconds: p.seconds, Margin: p.margin, "Win %": p.winPct, Points: p.points,
      Status: reason === "Missing probability" ? "Unknown" : reason === "Early" || reason === "Competitive" ? "Included" : "Excluded",
      Reason: reason };
  });
  return [
    { title: "Scoring before and after filtering",
      note: "Within " + q.clock + " seconds · absolute margin ≤ " + q.cap + " · " + q.low + "% ≤ win probability ≤ " + q.high + "%.",
      rows: ["Original", "Included", "Excluded", "Unknown"].map(group => {
        const plays = group === "Original" ? rows : rows.filter(r => r.Status === group);
        const points = plays.reduce((sum, r) => sum + r.Points, 0);
        return { Group: group, Plays: plays.length, Points: points, "Points per play": plays.length ? round(points / plays.length) : null };
      }) },
    { title: "Play decisions", rows },
  ];
};
