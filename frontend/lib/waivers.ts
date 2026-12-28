import { z } from "zod";
import type { League } from "./leagueImport.ts";
import {
  activeRosters,
  bestLineup,
  id,
  lineupSchema,
  weeklyPlayer,
  unique,
} from "./fantasyLineup.ts";

const form = lineupSchema.extend({
  team: id,
  slot: id,
  asOf: z.iso.datetime(),
  available: z.array(weeklyPlayer).min(1).max(500),
});

export function waivers(league: League, input: unknown) {
  const q = form.parse(input);
  const [roster] = activeRosters(league, q, [q.team]);
  const target = q.slots.find((s) => s.slot === q.slot);
  if (!target) throw Error("Unknown target");
  const taken = new Set(league.roster.map((p) => p.player));
  const pool = q.available.filter((p) => !taken.has(p.player));
  unique(pool.map((p) => p.player));
  const current = bestLineup(roster, q.slots);
  // Pin each add to the requested slot. The best assignment of other starters
  // and the lowest projected unused player are shared across all candidates.
  const others = bestLineup(
    roster,
    q.slots.filter((s) => s.slot !== q.slot),
  );
  const drop = others.bench.sort(
    (a, b) => a.points - b.points || a.player.localeCompare(b.player),
  )[0];
  if (others.points === null || !drop)
    throw Error("Cannot fill remaining slots with a drop");
  const remaining = others.points;
  const options = pool.filter(
    (p) => !p.bye && p.positions.some((pos) => target.accepts.includes(pos)),
  );
  const ranked = options
    .map((p) => {
      const total = +(remaining + p.points).toFixed(4);
      return {
        Add: p.player,
        Positions: p.positions.join(", "),
        Drop: drop.player,
        "Drop on bye": drop.bye ? "Yes" : "No",
        "Starter points": p.points,
        Total: total,
        Gain:
          current.points === null ? null : +(total - current.points).toFixed(4),
      };
    })
    .filter((r) => r.Gain === null || r.Gain > 0)
    .sort((a, b) => b.Total - a.Total || a.Add.localeCompare(b.Add));
  return {
    asOf: q.asOf,
    team: q.team,
    slot: q.slot,
    accepts: target.accepts,
    baseline: current.points,
    ranked,
    byes: pool.filter((p) => p.bye).map((p) => p.player),
  };
}
