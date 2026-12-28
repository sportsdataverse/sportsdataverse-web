import { z } from "zod";
import { round, type Report } from "./read.ts";
import { integer, key } from "./sportsInput.ts";
import { schedule, type Game } from "./gameContext.ts";

const form = z.strictObject({
  appointment: key, handover: z.iso.date(), tenure: z.enum(["Interim", "Permanent"]),
  window: integer.pipe(z.int().min(1).max(50)), verified: z.enum(["Verified", "Unverified"]),
  source: z.string().trim().min(1).max(160), dataset: schedule,
});

function summary(period: string, games: Game[]) {
  const n = games.length;
  const mean = (f: "strength" | "margin" | "restHours") =>
    n ? round(games.reduce((sum, g) => sum + g[f], 0) / n) : null;
  return { Window: period, Played: n, "Mean margin": mean("margin"),
    "Mean opponent strength": mean("strength"), "Mean rest hours": mean("restHours"),
    Home: games.filter(g => g.venue === "Home").length, Neutral: games.filter(g => g.venue === "Neutral").length,
    Away: games.filter(g => g.venue === "Away").length };
}

export const handover: Report = async params => {
  const q = form.parse(params);
  if (q.verified !== "Verified") return [{ title: "Unverified handover", rows: [],
    note: "Verify the effective date before comparing windows." }];
  const before = q.dataset.filter(g => g.date < q.handover).slice(-q.window);
  const after = q.dataset.filter(g => g.date >= q.handover).slice(0, q.window);
  const short = Math.min(before.length, after.length) < q.window;
  return [{ title: q.appointment + " · " + q.tenure + " from " + q.handover,
    note: (short ? "Short window. Actual counts shown. " : "") +
      "User-verified source · " + q.source + ". Differences are descriptive and can reflect schedule changes.",
    rows: [summary("Before", before), summary("After", after)] },
    { title: "Games in the comparison", rows: [...before, ...after].map(g => ({
      Window: g.date < q.handover ? "Before" : "After", Game: g.game, Date: g.date, Opponent: g.opponent,
      Strength: g.strength, Venue: g.venue, "Rest hours": g.restHours, Margin: g.margin,
    })) }];
};
