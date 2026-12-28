import { z } from "zod";
const key = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
const team = z.strictObject({
  id: key,
  name: z.string().trim().min(1).max(80),
});
const player = z.strictObject({ team: key, slot: key, player: key });
export const league = z
  .strictObject({
    version: z.literal(1),
    id: key,
    sport: z.enum(["nfl", "nba"]),
    teams: z.array(team).min(1).max(24),
    scoring: z
      .array(
        z.strictObject({ stat: key, points: z.number().min(-100).max(100) }),
      )
      .min(1)
      .max(40),
    roster: z.array(player).max(600),
  })
  .refine((l) => {
    const ids = new Set(l.teams.map((t) => t.id));
    return (
      ids.size === l.teams.length &&
      new Set(l.scoring.map((r) => r.stat)).size === l.scoring.length &&
      l.roster.every((p) => ids.has(p.team)) &&
      new Set(l.roster.map((p) => JSON.stringify([p.team, p.slot]))).size ===
        l.roster.length
    );
  });
export type League = z.infer<typeof league>;
export const aliases = z
  .array(
    z.strictObject({ sport: z.enum(["nfl", "nba"]), player: key, sdv: key }),
  )
  .max(5000);
export function review(l: League, mapping: z.infer<typeof aliases>) {
  const matches = new Map<string, Set<string>>();
  for (const m of mapping) {
    if (m.sport !== l.sport) continue;
    if (!matches.has(m.player)) matches.set(m.player, new Set());
    matches.get(m.player)!.add(m.sdv);
  }
  return l.roster.map((p) => {
    const choices = matches.get(p.player);
    const status = !choices
      ? "Unmatched"
      : choices.size > 1
        ? "Ambiguous"
        : "Matched";
    return { ...p, status, sdv: choices?.size === 1 ? [...choices][0] : null };
  });
}
export const sample: League = {
  version: 1,
  id: "demo",
  sport: "nfl",
  teams: [
    { id: "A", name: "Harbor" },
    { id: "B", name: "Summit" },
  ],
  scoring: [{ stat: "pass_td", points: 4 }],
  roster: [
    { team: "A", slot: "QB1", player: "p1" },
    { team: "B", slot: "QB1", player: "p2" },
  ],
};
