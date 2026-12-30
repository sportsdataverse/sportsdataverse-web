import { SITE } from "./metadata.ts";
import { assets } from "./publicSql.ts";

// Reviewed snapshots of the SQL Explorer example, limited to five rows.
// New data revisions get new IDs so published charts do not silently change.
const leaders = [
  [2024, { GS: 3830, BOS: 3799, HOU: 3727, UTAH: 3727, NY: 3704 }],
  [2025, { HOU: 3974, MEM: 3875, CHI: 3760, DEN: 3751, UTAH: 3724 }],
  [2026, { MIA: 3795, CHA: 3778, CHI: 3694, DAL: 3666, NO: 3598 }],
] as const;

export const publicCharts = leaders.map(([season, totals]) => {
  const id = "nba-rebounds-" + season + "-v1";
  const title = season + " NBA team rebounds";
  const rows = Object.entries(totals);
  const alt = title + ". Top five. " + rows.map(([team, value]) => team + " " + value).join(", ") + ".";
  const path = "/api/public/charts/" + id;
  const source = assets.find(a => a.file === season + ".csv")!;
  const link = SITE + "/data/embeds#" + id;
  const snippet = `<figure style="margin:0;max-width:480px">
  <img src="${SITE}${path}" width="480" height="290" alt="${alt}" style="width:100%;height:auto">
  <figcaption><a href="${link}">SportsDataverse · Source and chart details</a></figcaption>
</figure>`;
  return { id, title, season, rows, alt, path, source, link, snippet };
});
export type PublicChart = typeof publicCharts[number];
