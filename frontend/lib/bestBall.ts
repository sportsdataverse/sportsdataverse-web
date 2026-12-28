import { z } from "zod";
import {
  activeRosters,
  bestLineup,
  id,
  lineupSchema,
  weeklyPlayer,
} from "./fantasyLineup.ts";
import type { League } from "./leagueImport.ts";

const runs = 128;
const input = z.strictObject({
  seed: z.int().min(0).max(4294967295),
  teams: z.tuple([id, id]),
  slots: lineupSchema.shape.slots.max(12),
  players: z
    .array(
      z.strictObject({
        player: id,
        positions: weeklyPlayer.shape.positions,
        deviation: z.number().min(0).max(1000),
        weeks: z.array(weeklyPlayer.shape.points.nullable()).min(1).max(22),
      }),
    )
    .min(2)
    .max(64),
});

function normal(seed: number) {
  const draw = () =>
    ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
  return () =>
    Math.sqrt(-2 * Math.log(draw())) * Math.cos(2 * Math.PI * draw());
}

type Starter = {
  Week: number;
  Team: string;
  Slot: string;
  Player: string | null;
  Points: number;
  Eligible: number;
};
export function bestBall(league: League, raw: unknown) {
  const { seed, teams, slots, players } = input.parse(raw);
  const weeks = players[0].weeks.length;
  if (players.some((p) => p.weeks.length !== weeks))
    throw Error("Incomplete weeks");
  const selected = activeRosters(
    league,
    { slots, players: players.map((p) => ({ ...p, points: 0, bye: false })) },
    teams,
  );
  if (selected.some((s) => s.length > 32)) throw Error("Roster too large");
  // Assign draws in player ID order, even on byes, to keep reruns comparable.
  const ordered = players.sort((a, b) => (a.player < b.player ? -1 : 1));
  const index = new Map(ordered.map((p, i) => [p.player, i]));
  const squads = selected.map((s) => s.map((p) => index.get(p.player)!));
  const noise = normal(seed);
  const sample: Starter[] = [];
  const totals: number[][] = [[], []];
  const wins = [0, 0];
  for (let run = 0; run < runs; run++) {
    const scores = [0, 0];
    for (let w = 0; w < weeks; w++) {
      const outcomes = ordered.map((p) => {
        const points = p.weeks[w],
          variation = noise() * p.deviation;
        return {
          player: p.player,
          positions: p.positions,
          bye: points === null,
          points: points === null ? 0 : Math.round((points + variation) * 100),
        };
      });
      squads.forEach((s, i) => {
        const roster = s.map((j) => outcomes[j]);
        const { assigned } = bestLineup(roster, slots);
        for (const p of assigned.values()) scores[i] += p.points;
        if (run === 0)
          for (const slot of slots) {
            const p = assigned.get(slot.slot);
            sample.push({
              Week: w + 1,
              Team: teams[i],
              Slot: slot.slot,
              Player: p?.player ?? null,
              Points: (p?.points ?? 0) / 100,
              Eligible: roster.filter(
                (r) =>
                  !r.bye &&
                  r.positions.some((pos) => slot.accepts.includes(pos)),
              ).length,
            });
          }
      });
    }
    scores.forEach((n, i) => {
      totals[i].push(n / 100);
      wins[i] += n > scores[1 - i] ? 1 : n === scores[1 - i] ? 0.5 : 0;
    });
  }
  return {
    seed,
    runs,
    weeks,
    sample,
    summary: teams.map((Team, i) => {
      const scores = totals[i].sort((a, b) => a - b);
      const quantile = (p: number) => scores[Math.ceil(p * runs) - 1];
      return {
        Team,
        "Win %": +((wins[i] * 100) / runs).toFixed(2),
        P10: quantile(0.1),
        P50: quantile(0.5),
        P90: quantile(0.9),
        Vacancies: sample.filter((r) => r.Team === Team && r.Player === null)
          .length,
      };
    }),
  };
}
