import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, key } from "./sportsInput.ts";

const percent = z.number().min(0).max(100);
const player = z.strictObject({
  id: key, rim: percent, threes: percent, assistRate: percent,
}).refine(r => r.rim + r.threes <= 100);
const stint = z.strictObject({
  id: key, players: z.array(key).length(5),
  possessions: z.int().positive().max(1000), points: z.int().min(0).max(10000),
}).refine(s => new Set(s.players).size === s.players.length);
const form = z.strictObject({
  first: key, second: key,
  dataset: dataset.pipe(z.strictObject({ profiles: z.array(player).max(500), stints: z.array(stint).max(1000) })),
});

export const compatibility: Report = async params => {
  const { first, second, dataset: { profiles, stints } } = form.parse(params);
  if (first === second) fail("Select two different players.");
  distinct(profiles.map(p => p.id));
  distinct(stints.map(s => s.id));
  const pair = profiles.filter(p => p.id === first || p.id === second).sort((a, b) => a.id.localeCompare(b.id));
  if (pair.length !== 2) fail("Include one profile per selected player.");
  const [a, b] = pair;
  const shared = stints.filter(s => s.players.includes(a.id) && s.players.includes(b.id));
  const n = shared.reduce((sum, s) => sum + s.possessions, 0);
  const points = shared.reduce((sum, s) => sum + s.points, 0);
  const other = (p: z.infer<typeof player>) => 100 - (p.rim + p.threes);
  // Total variation in shot shares, in percentage points.
  const shotDifference = (Math.abs(a.rim - b.rim) + Math.abs(a.threes - b.threes) + Math.abs(other(a) - other(b))) / 2;
  const creation = Math.max(a.assistRate, b.assistRate);
  const rows = pair.map(p => ({ Player: p.id, "Rim %": p.rim, "Other twos %": round(other(p)),
    "Three-point share %": p.threes, "Assist rate %": p.assistRate }));
  return [{
    title: a.id + " + " + b.id + " · Inferred compatibility",
    note: "A descriptive score from 0 to 100 averages shot mix difference and the higher assist rate. It favors complementary shot locations and a strong creator. It cannot predict lineup efficiency.",
    rows: [{ Compatibility: round((shotDifference + creation) / 2), "Shot mix difference": round(shotDifference), "Highest assist rate %": creation }],
  }, {
    title: "Observed offense together",
    note: n ? "Team scoring in supplied shared stints. Teammates and opponents also affect the result." : "No shared possessions in the supplied stints. Joint efficiency is unavailable.",
    rows: [{ "Shared stints": shared.length, Possessions: n, Points: n ? points : null, "Points per 100": n ? round(100 * points / n) : null }],
  }, {
    title: "Individual profiles", rows, plot: { x: "Three-point share %", y: "Assist rate %", label: "Shot selection and playmaking",
      points: pair.map(p => ({ x: p.threes, y: p.assistRate, name: p.id })) },
  }];
};
