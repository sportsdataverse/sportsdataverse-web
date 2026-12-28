import { z } from "zod";
import type { League } from "./leagueImport.ts";
import { projectedPoints } from "./customScoring.ts";
import { id, unique } from "./fantasyLineup.ts";

const age = z.int().min(16).max(70);
const factor = z.number().min(0).max(10);
const cohort = z
  .strictObject({
    age,
    position: id,
    low: factor,
    expected: factor,
    high: factor,
  })
  .refine((c) => c.low <= c.expected && c.expected <= c.high);
const form = z.strictObject({
  years: z.int().min(1).max(10),
  discountPct: z.number().min(0).max(100),
  cohorts: z.array(cohort).max(500),
  players: z
    .array(
      z.strictObject({
        player: id,
        position: id,
        age,
        games: z.array(z.number().min(0).max(110)).min(1).max(10),
        perGame: z
          .array(
            z.strictObject({
              stat: id,
              value: z.number().min(-10000).max(10000),
            }),
          )
          .max(40),
      }),
    )
    .min(1)
    .max(100),
});

const round = (n: number) => +n.toFixed(4);
export function dynasty(league: League, input: unknown) {
  const q = form.parse(input);
  unique(league.roster.map((p) => p.player));
  unique(q.cohorts.map((c) => c.position + "/" + c.age));
  const scoring = projectedPoints(
    league,
    q.players.map((p) => ({
      player: p.player,
      position: p.position,
      stats: p.perGame,
    })),
    league.scoring,
  );
  return q.players.map((p, index) => {
    const base = scoring[index].summary.League;
    const annual = Array.from({ length: q.years }, (_, i) => {
      const age = p.age + i;
      const c = q.cohorts.find(
        (c) => c.age === age && c.position === p.position,
      );
      const games = p.games[i] ?? null;
      const details = { Year: i + 1, Age: age, Games: games };
      if (!c || games === null || base === null)
        return {
          ...details,
          Projected: null,
          Value: null,
          Low: null,
          High: null,
          Coverage: !c
            ? "Unsupported cohort"
            : games === null
              ? "Missing usage"
              : scoring[index].summary["League status"],
        };
      const discount = (1 + q.discountPct / 100) ** i;
      const projected = round(base * games * c.expected);
      const low = round(base * games * c.low),
        high = round(base * games * c.high);
      return {
        ...details,
        Projected: projected,
        Value: round(projected / discount),
        Low: round(Math.min(low, high) / discount),
        High: round(Math.max(low, high) / discount),
        Coverage: "Complete",
      };
    });
    const missing = annual.find((r) => r.Value === null);
    const total = missing
      ? null
      : round(annual.reduce((s, r) => s + r.Value!, 0));
    return {
      summary: {
        Player: p.player,
        Position: p.position,
        "Points per game": base,
        Value: total,
        Coverage: missing?.Coverage ?? "Complete",
      },
      annual,
    };
  });
}
