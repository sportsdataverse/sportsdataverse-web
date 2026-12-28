import { z } from "zod";
import { league, type League } from "./leagueImport.ts";
import { projectedPoints } from "./customScoring.ts";

const entry = z.strictObject({
  league,
  refreshed: z.iso.datetime(),
  label: z.string().trim().min(1).max(60),
  pending: z.array(z.string().max(48)).max(600),
  lines: z.array(z.unknown()).max(600),
});
export type Snapshot = z.infer<typeof entry>;
export function leagueId(l: League) {
  return l.sport + "/" + l.id;
}
export function snapshot(raw: unknown) {
  const s = entry.parse(raw);
  if (Date.parse(s.refreshed) > Date.now() + 60000)
    throw Error("Future snapshot");
  const ids = new Set(s.league.roster.map((p) => p.player));
  if (
    ids.size !== s.league.roster.length ||
    s.pending.some((p) => !ids.has(p)) ||
    new Set(s.pending).size !== s.pending.length
  )
    throw Error("Check the roster and pending decisions");
  if (s.lines.length) projectedPoints(s.league, s.lines, s.league.scoring);
  return s;
}
export function combine(items: Snapshot[]) {
  const count = new Map<string, number>();
  for (const s of items)
    for (const p of s.league.roster) {
      const key = s.league.sport + "/" + p.player;
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  return items
    .flatMap((s) => {
      const scores = s.lines.length
        ? projectedPoints(s.league, s.lines, s.league.scoring)
        : [];
      const byId = new Map(
        scores.map((r) => [r.summary.Player, r.summary.League]),
      );
      return s.league.roster.map((p) => ({
        League: leagueId(s.league),
        Player: p.player,
        Team: p.team,
        Slot: p.slot,
        Scoring: s.label,
        Projection: byId.get(p.player) ?? null,
        Leagues: count.get(s.league.sport + "/" + p.player),
        Decision: s.pending.includes(p.player) ? "Pending" : "—",
      }));
    })
    .sort(
      (a, b) => b.Leagues! - a.Leagues! || a.Player.localeCompare(b.Player),
    );
}
