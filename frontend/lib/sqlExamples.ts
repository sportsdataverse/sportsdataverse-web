import { assets, example } from "./publicSql.ts";

export const sqlExamples = [
  { id: "rebounds", name: "Total rebounds", sql: example },
  { id: "scoring", name: "Points per game", sql: `SELECT team_abbreviation AS team, value AS points_per_game
FROM stats
WHERE stat_name = 'avgPoints'
ORDER BY points_per_game DESC, team` },
  { id: "assists", name: "Assists per turnover", sql: `SELECT team_abbreviation AS team, value AS assist_turnover_ratio
FROM stats
WHERE stat_name = 'assistTurnoverRatio'
ORDER BY assist_turnover_ratio DESC, team` },
  { id: "fields", name: "Available statistics", sql: `SELECT stat_name, stat_display_name, count(value) AS reported_values
FROM stats
GROUP BY stat_name, stat_display_name
ORDER BY stat_name, stat_display_name` },
];

// Never accept SQL text or arbitrary data sources from a shared URL.
export function sqlStart(file?: string | string[], exampleId?: string | string[]) {
  const asset = assets.find(a => a.file === file);
  const preset = sqlExamples.find(p => p.id === exampleId);
  const invalid = (file !== undefined && !asset) || (exampleId !== undefined && !preset);
  return {
    file: invalid || !asset ? assets[0].file : asset.file,
    example: invalid || !preset ? sqlExamples[0] : preset,
    invalid,
  };
}

export function sqlExampleLink(file: string, sql: string) {
  const preset = sqlExamples.find(p => p.sql === sql);
  if (!preset || !assets.some(a => a.file === file)) return null;
  return "/data/sql?" + new URLSearchParams({ file, example: preset.id });
}
