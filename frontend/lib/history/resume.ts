import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key } from "./sportsInput.ts";

const venue = z.enum(["Home", "Neutral", "Away"]);
const result = z.enum(["Win", "Loss"]);
const game = z.strictObject({ game: key, opponent: key, rank: z.int().min(1).max(500), venue, result });
const change = z.strictObject({ game: key, venue: venue.optional(), result: result.optional() })
  .refine(c => c.venue || c.result);
const input = z.strictObject({
  season: integer.pipe(z.int().min(1900).max(2100)),
  dataset: dataset.pipe(z.array(game).min(1).max(80)),
  changes: dataset.pipe(z.array(change).max(80)),
});
type Game = z.infer<typeof game>;

const thresholds = { Home: [30, 75, 160], Neutral: [50, 100, 200], Away: [75, 135, 240] };
function group(g: Game) {
  return 1 + thresholds[g.venue].filter(boundary => g.rank > boundary).length;
}
function meanRank(games: Game[]) {
  return games.length ? round(games.reduce((sum, g) => sum + g.rank, 0) / games.length) : null;
}
function record(label: string, games: Game[]) {
  const wins = games.filter(g => g.result === "Win");
  return { Record: label, Played: games.length, Wins: wins.length, Losses: games.length - wins.length,
    "Mean opponent rank": meanRank(games), "Mean opponent rank in wins": meanRank(wins) };
}

export const resume: Report = async params => {
  const { season, dataset: original, changes } = input.parse(params);
  distinct(original.map(g => g.game));
  distinct(changes.map(c => c.game));
  const edits = new Map(changes.map(c => [c.game, c]));
  if (changes.some(c => !original.some(g => g.game === c.game))) fail("Select games from this season.");
  const revised = original.map(g => {
    const edit = edits.get(g.game);
    return { ...g, venue: edit?.venue ?? g.venue, result: edit?.result ?? g.result };
  });
  return [
    { title: season + " · venue-v1", rows: [record("Original", original), record("Scenario", revised)],
      note: "Opponent ranks are held fixed. Lower numbers indicate stronger opponents. Changes apply only to this calculation." },
    { title: "Records by group", rows: [1, 2, 3, 4].flatMap(n => [
      record("G" + n + " original", original.filter(g => group(g) === n)),
      record("G" + n + " scenario", revised.filter(g => group(g) === n)),
    ]) },
    { title: "Game comparisons", rows: revised.map((g, i) => ({
      Game: g.game, Opponent: g.opponent, Rank: g.rank, "Original venue": original[i].venue,
      Venue: g.venue, "Original result": original[i].result, Result: g.result,
      "Original group": group(original[i]), Group: group(g),
    })) },
  ];
};
