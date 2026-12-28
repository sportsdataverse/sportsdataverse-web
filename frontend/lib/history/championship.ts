import { z } from "zod";
import { fail, type Report } from "./read.ts";
import { dataset, distinct, key } from "./sportsInput.ts";

const score = z.int().min(0).max(300);
const scenario = z.strictObject({
  conference: key, season: z.int().min(1900).max(2100), rules: z.literal("round-robin-v1"),
  games: z.array(z.strictObject({
    a: key, b: key, result: z.union([z.tuple([score, score]), key, z.null()]),
  })).min(6).max(66),
});

export const championship: Report = async params => {
  const { dataset: config } = z.strictObject({ dataset: dataset.pipe(scenario) }).parse(params);
  const { games, conference, season, rules } = config;
  const teams = Array.from(new Set(games.flatMap(g => [g.a, g.b]))).sort();
  distinct(games.map(g => [g.a, g.b].sort().join("/")));
  if (teams.length * (teams.length - 1) / 2 !== games.length || games.some(g => g.a === g.b))
    fail("Include each team pairing exactly once.");
  const remaining = games.filter(g => g.result === null);
  if (remaining.length > 10) fail("Select results until ten or fewer games remain undecided.");
  const fixed = games.map(({ a, b, result }) => {
    if (Array.isArray(result)) {
      if (result[0] === result[1]) fail("This ruleset requires a winner for each game.");
      return result[0] > result[1] ? a : b;
    }
    if (result !== null && result !== a && result !== b) fail("Select a winner from the game's two teams.");
    return result;
  });

  const rows = Array.from({ length: 2 ** remaining.length }, (_, path) => {
    let bit = 0;
    const choices: string[] = [];
    const wins = new Map(teams.map(t => [t, 0]));
    const winners = games.map(({ a, b }, i) => {
      const winner = fixed[i] ?? (path & (1 << bit++) ? a : b);
      if (!fixed[i]) choices.push(a + " vs " + b + " → " + winner);
      wins.set(winner, wins.get(winner)! + 1);
      return winner;
    });
    const cutoff = [...wins.values()].sort((a, b) => b - a)[1];
    const qualified = teams.filter(t => wins.get(t)! > cutoff);
    const tied = teams.filter(t => wins.get(t) === cutoff);
    let unresolved: string[] = [];
    if (qualified.length + tied.length === 2) qualified.push(...tied);
    else if (tied.length === 2) {
      const meeting = games.findIndex(g => tied.includes(g.a) && tied.includes(g.b));
      qualified.push(winners[meeting]);
    } else unresolved = tied;
    return { Path: path + 1, Winners: choices.join(" / ") || "All fixed",
      Wins: teams.map(t => t + " " + wins.get(t)).join(", "),
      Qualified: qualified.join(", ") || "Pending", Unresolved: unresolved.join(", ") || "None" };
  });
  return [{ title: conference + " · " + season + " · " + rules, rows,
    note: rows.length + " possible paths. Each combination appears once. No win probabilities are assumed.",
    scenario: JSON.stringify(config, null, 2) }];
};
