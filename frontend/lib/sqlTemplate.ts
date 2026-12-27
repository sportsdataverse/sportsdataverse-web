import { z } from "zod";
import { assets, previewSql } from "./publicSql.ts";

export const compareExample = `SELECT stats.team_abbreviation AS team, stats.value AS rebounds,
       comparison.value AS prior, stats.value - comparison.value AS change
FROM stats JOIN comparison
ON stats.team_abbreviation = comparison.team_abbreviation
AND stats.stat_name = comparison.stat_name
WHERE stats.stat_name = 'totalRebounds'
ORDER BY change DESC, team`;

const source = z.string().refine(file => assets.some(asset => asset.file === file));
export const template = z.strictObject({
  version: z.literal(1), file: source, comparison: source,
  sql: z.string().max(2000).refine(sql => {
    try { previewSql(sql); return true; } catch { return false; }
  }),
}).refine(t => t.file.slice(0, 4) !== t.comparison.slice(0, 4));
