import { z } from "zod";
import { round, type Report } from "./read.ts";
import { dataset, distinct, integer, key } from "./sportsInput.ts";

const percent = z.number().min(0).max(100);
const profile = z.strictObject({
  id: key, usage: percent, assists: percent, threes: percent, ppm: z.number().min(0).max(10),
});
const candidate = profile.extend({
  available: z.boolean(), eligible: z.boolean(),
  positions: z.array(key).max(10), destinations: z.array(key).max(100),
});
const form = z.strictObject({
  team: key, position: key, minutes: integer.pipe(z.int().min(1).max(48)),
  dataset: dataset.pipe(z.strictObject({ departing: profile, candidates: z.array(candidate).max(500) })),
});

export const replacements: Report = async params => {
  const { team, position, minutes, dataset: { departing: d, candidates } } = form.parse(params);
  distinct([d.id, ...candidates.map(c => c.id)]);
  const ranked = candidates.filter(c => c.available && c.eligible && c.positions.includes(position) && c.destinations.includes(team))
    .map(c => {
      const roleDistance = (Math.abs(c.usage - d.usage) + Math.abs(c.assists - d.assists) + Math.abs(c.threes - d.threes)) / 3;
      const gap = (c.ppm - d.ppm) * minutes;
      // The rank compares projected production at a common workload, not total season points.
      const score = roleDistance + Math.abs(gap);
      return { c, gap, roleDistance, score };
    }).sort((a, b) => a.score - b.score || a.c.id.localeCompare(b.c.id));
  const rows = ranked.map(({ c, gap, roleDistance, score }, i) => ({
    Rank: i + 1, Player: c.id, Positions: c.positions.join(", "), Distance: round(score),
    "Role difference": round(roleDistance), "Points per minute": c.ppm, "Projected points": round(c.ppm * minutes),
    "Point change": round(gap), Shortfall: round(Math.max(0, -gap)),
  }));
  return [{
    title: team + " · " + position + " · " + minutes + " minutes in place of " + d.id,
    note: rows.length + " of " + candidates.length + " candidates qualify. Baseline " + round(d.ppm * minutes) +
      " points. Lower distance ranks first. Add the absolute point change to the average percentage-point difference in usage, assist rate and three-point attempt share. Rates are assumed constant.",
    rows,
    plot: rows.length ? { x: "Role difference (percentage points)", y: "Point change", label: "Candidate tradeoffs",
      points: rows.map(r => ({ name: r.Player, x: r["Role difference"], y: r["Point change"] })) } : undefined,
  }];
};
