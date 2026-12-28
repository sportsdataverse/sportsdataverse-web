import { z } from "zod";
import { type Report } from "./read.ts";
import { dataset, distinct, integer, key } from "./sportsInput.ts";

const year = z.int().min(1900).max(2100);
const percent = z.number().min(0).max(100);
const player = z.strictObject({
  player: key, competition: key, season: year, minutes: z.number().min(0).max(10000),
  usagePct: percent, assistPct: percent, threePct: percent.nullable(), stocks36: z.number().min(0).max(100),
});
const form = z.strictObject({
  competition: key, season: integer.pipe(year), minimum: integer.pipe(z.int().positive()),
  dataset: dataset.pipe(z.array(player).max(1500)),
});

function classify(r: z.infer<typeof player>, minimum: number) {
  if (r.minutes < minimum) return { Role: "Insufficient sample", Evidence: "Below " + minimum + " minutes" };
  if (r.assistPct >= 25) return { Role: "Playmaker", Evidence: "Assist rate ≥ 25%" };
  if (r.usagePct >= 25) return { Role: "Primary scorer", Evidence: "Usage ≥ 25%" };
  if (r.stocks36 >= 2.5) return { Role: "Defensive specialist", Evidence: "Steals + blocks ≥ 2.5 per 36" };
  if (r.threePct !== null && r.threePct >= 37) return { Role: "Shooter", Evidence: "Three-point rate ≥ 37%" };
  return { Role: "Generalist", Evidence: "No specialist threshold met" };
}

export const roles: Report = async params => {
  const q = form.parse(params);
  const selected = q.dataset.filter(r => r.competition === q.competition && r.season === q.season);
  distinct(selected.map(r => r.player));
  const rows = selected.map(r => ({
    Player: r.player, ...classify(r, q.minimum), Minutes: r.minutes,
    "Usage %": r.usagePct, "Assist %": r.assistPct, "3P %": r.threePct, "Steals + blocks / 36": r.stocks36,
  })).sort((a, b) => a.Role.localeCompare(b.Role) || a.Player.localeCompare(b.Player));
  return [{
    title: q.competition + " · " + q.season + " · Player roles v1",
    note: "Descriptive rules use the first qualifying indicator in order of assists, usage, defense and shooting. Set threePct to null for no attempts. These labels do not account for shot volume or assignment difficulty.",
    rows,
  }];
};
