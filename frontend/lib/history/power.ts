import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key } from "./sportsInput.ts";

const points = z.int().min(0).max(400);
const effect = z.number().min(-100).max(100);
const weight = integer.pipe(z.int().min(0).max(100));
const year = z.int().min(1900).max(2100);
const game = z.strictObject({
  id: key, scored: points, allowed: points, lateFor: points, lateAgainst: points,
  opponentStrength: effect, venue: z.enum(["Home", "Away", "Neutral"]),
}).refine(g => g.scored >= g.lateFor && g.allowed >= g.lateAgainst);
const team = z.strictObject({
  team: key, season: year, prior: effect, returning: effect, conference: effect,
  games: z.array(game).min(1).max(200),
});
const form = z.strictObject({
  season: integer.pipe(year), offense: weight, defense: weight, schedule: weight, recency: weight,
  home: integer.pipe(z.int().min(0).max(30)), cap: integer.pipe(z.int().min(1).max(400)),
  preseason: weight, returning: weight, conference: weight, garbage: z.enum(["Remove", "Keep"]),
  dataset: dataset.pipe(z.array(team).min(2).max(500)),
});
const byTeam = (a: { Team: string }, b: { Team: string }) => a.Team < b.Team ? -1 : a.Team > b.Team ? 1 : 0;
const mean = (xs: number[]) => xs.reduce((n, x) => n + x, 0) / xs.length;

export const power: Report = async params => {
  const q = form.parse(params);
  const teams = q.dataset.filter(t => t.season === q.season);
  if (teams.length < 2) fail("Include at least two teams in the selected season.");
  distinct(teams.map(t => t.team));
  const rated = teams.map(t => {
    distinct(t.games.map(g => g.id));
    const parts = t.games.map(g => {
      const scored = g.scored - (q.garbage === "Remove" ? g.lateFor : 0);
      const allowed = g.allowed - (q.garbage === "Remove" ? g.lateAgainst : 0);
      const offense = Math.min(scored, allowed + q.cap) * q.offense / 100;
      const defense = -Math.min(allowed, scored + q.cap) * q.defense / 100;
      const schedule = g.opponentStrength * q.schedule / 100;
      const home = g.venue === "Home" ? -q.home : g.venue === "Away" ? q.home : 0;
      return { offense, defense, schedule, home, value: offense + defense + schedule + home };
    });
    const values = parts.map(p => p.value);
    const recent = mean(values.slice(Math.floor(parts.length / 2)));
    const components = {
      Offense: round(mean(parts.map(p => p.offense))), Defense: round(mean(parts.map(p => p.defense))),
      Schedule: round(mean(parts.map(p => p.schedule))), Venue: round(mean(parts.map(p => p.home))),
      Recency: round((recent - mean(values)) * q.recency / 100),
      Preseason: round(t.prior * q.preseason / 100), Returning: round(t.returning * q.returning / 100),
      Conference: round(t.conference * q.conference / 100),
    };
    const rating = round(Object.values(components).reduce((n, v) => n + v, 0));
    const baseline = round(mean(t.games.map(g => g.scored - g.allowed)));
    return { Team: t.team, Games: t.games.length, Rating: rating, Baseline: baseline,
      Change: round(rating - baseline), ...components };
  });
  const baseline = [...rated].sort((a, b) => b.Baseline - a.Baseline || byTeam(a, b));
  const ranked = rated.sort((a, b) => b.Rating - a.Rating || byTeam(a, b));
  return [{ title: q.season + " · Power model v1",
    note: "The rating sums the displayed components. Cap the winning side before weighting. Recency shifts toward the latest half. Baseline is raw average margin. Ties use team ID in ascending order.",
    rows: ranked.map((t, i) => ({ Rank: i + 1, "Ranks gained": baseline.indexOf(t) - i, ...t })) }];
};
