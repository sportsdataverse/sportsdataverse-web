import { z } from "zod";
import type { League } from "./leagueImport.ts";

export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
export const weeklyPlayer = z.strictObject({
  player: id,
  positions: z.array(id).min(1).max(8),
  bye: z.boolean(),
  points: z.number().min(-10000).max(10000),
});
export type WeeklyPlayer = z.infer<typeof weeklyPlayer>;
export const lineupSchema = z.strictObject({
  slots: z
    .array(z.strictObject({ slot: id, accepts: z.array(id).min(1).max(8) }))
    .min(1)
    .max(24),
  players: z.array(weeklyPlayer).min(1).max(600),
});
type Setup = z.infer<typeof lineupSchema>;
export function unique(values: string[]) {
  if (new Set(values).size !== values.length) throw Error("Duplicate ID");
}
export function activeRosters(league: League, q: Setup, teams: string[]) {
  unique(teams);
  unique(league.roster.map((p) => p.player));
  unique(q.slots.map((s) => s.slot));
  unique(q.players.map((p) => p.player));
  const pool = new Map(q.players.map((p) => [p.player, p]));
  const squads = teams.map((team) => {
    const roster = league.roster.filter((p) => p.team === team);
    if (!roster.length) throw Error("Unknown or empty team");
    return roster.map(({ player }) => {
      const found = pool.get(player);
      if (!found) throw Error("Missing projection");
      return found;
    });
  });
  if (squads.flat().length !== pool.size)
    throw Error("Only include selected teams");
  return squads;
}

// Each slot holds one player. Process higher scores first. Reassignment along
// an augmenting path frees a slot without removing a better player.
export function bestLineup(roster: WeeklyPlayer[], slots: Setup["slots"]) {
  const assigned = new Map<string, WeeklyPlayer>();
  function place(p: WeeklyPlayer, seen: Set<string>): boolean {
    for (const { slot, accepts } of slots) {
      if (seen.has(slot) || !accepts.some((pos) => p.positions.includes(pos)))
        continue;
      seen.add(slot);
      const current = assigned.get(slot);
      if (!current || place(current, seen)) {
        assigned.set(slot, p);
        return true;
      }
    }
    return false;
  }
  for (const p of roster
    .filter((p) => !p.bye)
    .sort((a, b) => b.points - a.points || a.player.localeCompare(b.player))) {
    if (assigned.size === slots.length) break;
    place(p, new Set());
  }
  const starters = Array.from(assigned.values());
  const bench = roster.filter((p) => !starters.includes(p));
  const points =
    assigned.size === slots.length
      ? +starters.reduce((sum, p) => sum + p.points, 0).toFixed(4)
      : null;
  return { points, assigned, bench };
}
