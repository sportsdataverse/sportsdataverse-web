import { z } from "zod";
import type { League } from "./leagueImport.ts";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,48}$/);
export const draft = z.strictObject({
  sport: z.enum(["nfl", "nba"]),
  league: id,
  teams: z.array(id).min(1).max(24),
  slots: z
    .array(z.strictObject({ position: id, count: z.int().min(1).max(30) }))
    .min(1)
    .max(20),
  players: z
    .array(
      z.strictObject({
        player: id,
        position: id,
        projection: z.number().min(-1000).max(10000),
      }),
    )
    .min(1)
    .max(600),
  history: z
    .array(
      z.strictObject({
        team: id,
        player: id,
        kind: z.enum(["Keeper", "Pick"]),
      }),
    )
    .max(600),
});
export type Draft = z.infer<typeof draft>;
export function board(data: unknown, league?: League) {
  const d = draft.parse(data);
  const teams = new Set(d.teams);
  const need = new Map(d.slots.map((s) => [s.position, s.count]));
  const players = new Map(d.players.map((p) => [p.player, p]));
  const claimed = new Set<string>();
  if (
    league &&
    (d.league !== league.id ||
      d.sport !== league.sport ||
      teams.size !== league.teams.length ||
      league.teams.some((t) => !teams.has(t.id)))
  )
    throw Error("Different league");
  if (
    teams.size !== d.teams.length ||
    need.size !== d.slots.length ||
    players.size !== d.players.length ||
    d.players.some((p) => !need.has(p.position))
  )
    throw Error("Check positions and duplicate IDs");
  const needs = d.teams.flatMap((team) =>
    d.slots.map((s) => ({ team, position: s.position, open: s.count })),
  );
  for (const h of d.history) {
    const p = players.get(h.player);
    const row = needs.find(
      (r) => r.team === h.team && r.position === p?.position,
    );
    if (!row || !row.open || claimed.has(h.player))
      throw Error("Unknown, claimed or full");
    claimed.add(h.player);
    row.open--;
  }
  const available = d.players
    .filter((p) => !claimed.has(p.player))
    .sort(
      (a, b) => b.projection - a.projection || a.player.localeCompare(b.player),
    );
  const scarcity = d.slots.map((s) => {
    const open = needs
      .filter((n) => n.position === s.position)
      .reduce((n, r) => n + r.open, 0);
    const pool = available.filter((p) => p.position === s.position);
    return {
      Position: s.position,
      Open: open,
      Available: pool.length,
      Surplus: pool.length - open,
      "Last starter": open ? (pool[open - 1]?.projection ?? null) : null,
    };
  });
  return { data: d, available, needs, scarcity };
}
export const draftKey = (scope: string, l: League) =>
  ["draft", scope, l.sport, l.id].join(":");
