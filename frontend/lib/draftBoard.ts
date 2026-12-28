import { z } from "zod";
import type { League } from "./leagueImport.ts";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,48}$/);
const dollars = z.int().min(1).max(1000000);
export const draft = z.strictObject({
  sport: z.enum(["nfl", "nba"]),
  league: id,
  auction: z.strictObject({ budget: dollars, minimum: dollars }).optional(),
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
        price: dollars.optional(),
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
  if (!d.auction) {
    if (d.history.some((h) => h.price !== undefined))
      throw Error("Auction disabled");
    return { data: d, available, needs, scarcity };
  }
  const { budget, minimum } = d.auction;
  const balances = d.teams.map((team) => {
    const open = needs
      .filter((r) => r.team === team)
      .reduce((n, r) => n + r.open, 0);
    let remaining = budget;
    for (const h of d.history) {
      if (h.team !== team) continue;
      if (h.price === undefined || h.price < minimum)
        throw Error("Missing or low price");
      remaining -= h.price;
    }
    if (remaining < minimum * open) throw Error("Reserve required");
    return {
      Team: team,
      Remaining: remaining,
      Open: open,
      "Maximum bid": open ? remaining - minimum * (open - 1) : 0,
    };
  });
  const premium = balances.reduce(
    (n, b) => n + (b.Open ? b.Remaining - minimum * b.Open : 0),
    0,
  );
  // Price the position's remaining starters against the first unclaimed reserve.
  // Without a reserve use the lowest available projection as a conservative floor.
  const demand = scarcity.flatMap((s) => {
    const pool = available.filter((p) => p.position === s.Position);
    const baseline = (pool[s.Open] ?? pool.at(-1))?.projection;
    if (baseline === undefined) return [];
    return pool.slice(0, s.Open).map((p) => ({
      Player: p.player,
      Position: p.position,
      Replacement: baseline,
      Gain: p.projection - baseline,
    }));
  });
  const weight = demand.reduce((n, p) => n + p.Gain, 0);
  const targets = demand.map((p) => {
    const exact = premium * (weight ? p.Gain / weight : 1 / demand.length);
    return {
      ...p,
      Value: minimum + Math.floor(exact),
      fraction: exact - Math.floor(exact),
    };
  });
  // Whole dollars, apportioned by largest remainder. Missing starters keep
  // their minimum reserved and completed managers no longer fund the pool.
  const leftover = premium - targets.reduce((n, p) => n + p.Value - minimum, 0);
  targets
    .sort((a, b) => b.fraction - a.fraction)
    .slice(0, leftover)
    .forEach((p) => p.Value++);
  const values = targets
    .sort((a, b) => b.Value - a.Value || b.Gain - a.Gain)
    .map(({ Player, Position, Replacement, Gain, Value }) => ({
      Player,
      Position,
      Replacement,
      Gain: +Gain.toFixed(4),
      Value,
    }));
  return {
    data: d,
    available,
    needs,
    scarcity,
    auction: { balances, values, minimum },
  };
}
export const draftKey = (scope: string, l: League) =>
  ["draft", scope, l.sport, l.id].join(":");
