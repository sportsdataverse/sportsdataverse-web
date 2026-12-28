import { z } from "zod";
import type { League } from "./leagueImport.ts";
const id = z.string().min(1).max(48);
const score = z.number().min(-100000).max(100000);
const week = z.int().min(1).max(52);
const matchup = z.discriminatedUnion("state", [
  z.strictObject({
    week,
    state: z.literal("final"),
    a: id,
    b: id,
    scoreA: score,
    scoreB: score,
  }),
  z.strictObject({
    week,
    state: z.literal("open"),
    a: id,
    b: id,
    scoreA: score.nullish(),
    scoreB: score.nullish(),
  }),
  z.strictObject({ week, state: z.literal("bye"), a: id }),
]);

function award(a: number, b: number) {
  return a > b ? 1 : a === b ? 0.5 : 0;
}
export function scheduleLuck(league: League, input: unknown) {
  const games = z.array(matchup).min(1).max(1248).parse(input);
  const teams = new Map(league.teams.map((t) => [t.id, t.name]));
  const entered = new Set<string>();
  const weeks = new Map<number, Map<string, number>>();
  for (const g of games) {
    for (const team of g.state === "bye" ? [g.a] : [g.a, g.b]) {
      const key = g.week + "/" + team;
      if (!teams.has(team) || entered.has(key))
        throw Error("Unknown or duplicate weekly participant.");
      entered.add(key);
    }
    if (g.state !== "final") continue;
    const scores = weeks.get(g.week) ?? new Map<string, number>();
    scores.set(g.a, g.scoreA);
    scores.set(g.b, g.scoreB);
    weeks.set(g.week, scores);
  }
  return league.teams.map((team) => {
    const included = games
      .flatMap((g) => {
        if (g.state !== "final" || (g.a !== team.id && g.b !== team.id))
          return [];
        const opponent = g.a === team.id ? g.b : g.a;
        const scores = weeks.get(g.week)!;
        const own = scores.get(team.id)!;
        const others = [...scores]
          .filter(([id]) => id !== team.id)
          .map(([, s]) => s);
        const credit = others.reduce((n, s) => n + award(own, s), 0);
        const actual = award(own, scores.get(opponent)!);
        const expected = credit / others.length;
        return [
          {
            Week: g.week,
            Opponent: opponent,
            Score: own,
            Against: scores.get(opponent)!,
            Actual: actual,
            "All-play wins": credit,
            Opponents: others.length,
            Expected: expected,
            Luck: actual - expected,
          },
        ];
      })
      .sort((a, b) => a.Week - b.Week);
    const actual = included.reduce((s, r) => s + r.Actual, 0);
    const expected = included.reduce((s, r) => s + r.Expected, 0);
    return {
      id: team.id,
      name: team.name,
      included,
      actual,
      expected,
      luck: actual - expected,
    };
  });
}
