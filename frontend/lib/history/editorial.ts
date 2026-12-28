import { z } from "zod";
import { distinct, key } from "./sportsInput.ts";
import { fail } from "./read.ts";

const score = z.int().min(0).max(500);
const base = {
  game: key,
  date: z.iso.date(),
  available: z.iso.date(),
  source: key,
  home: key,
  away: key,
  revision: z.int().positive(),
};
export const archive = z
  .array(
    z
      .discriminatedUnion("status", [
        z.strictObject({
          ...base,
          status: z.literal("Final"),
          score: z.tuple([score, score]),
        }),
        z.strictObject({
          ...base,
          status: z.enum(["Scheduled", "Postponed", "Cancelled"]),
        }),
      ])
      .refine(
        (g) =>
          g.home !== g.away && (g.status !== "Final" || g.available >= g.date),
      ),
  )
  .max(300);
type Event = z.infer<typeof archive>[number];
export type Final = Extract<Event, { status: "Final" }>;

// Select revisions before filtering status. A withdrawal supersedes an earlier final.
export function finals(events: Event[], cutoff: string) {
  const known = events.filter((g) => g.available <= cutoff);
  distinct(known.map((g) => g.game + "/" + g.revision));
  const latest = new Map<string, Event>();
  for (const g of known.sort((a, b) => a.revision - b.revision)) {
    const old = latest.get(g.game);
    if (old && old.available > g.available) fail("Check revision dates.");
    latest.set(g.game, g);
  }
  return Array.from(latest.values())
    .filter((g): g is Final => g.status === "Final" && g.date <= cutoff)
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.game.localeCompare(b.game),
    );
}
export function includesTeam(g: Final, team: string) {
  return g.home === team || g.away === team;
}
export function margin(g: Final, team: string) {
  return (g.score[0] - g.score[1]) * (g.home === team ? 1 : -1);
}
