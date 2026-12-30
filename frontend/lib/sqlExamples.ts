import { assets, example } from "./publicSql.ts";
import { recipes } from "./sqlRecipes.ts";
import { measures, teamExample, type TeamExample } from "./sqlTeams.ts";

export type SqlExample = { id: string; name: string; sql: string; pair?: TeamExample["pair"] };

export const sqlExamples: SqlExample[] = [
  ...measures.map(({ id, name, column, stat }) => ({
    id, name, sql: id === "rebounds" ? example : `SELECT team_abbreviation AS team, value AS ${column}
FROM stats
WHERE stat_name = '${stat}'
ORDER BY ${column} DESC, team`,
  })),
  { id: "fields", name: "Available statistics", sql: `SELECT stat_name, stat_display_name, count(value) AS reported_values
FROM stats
GROUP BY stat_name, stat_display_name
ORDER BY stat_name, stat_display_name` },
  ...recipes,
];

// Never accept SQL text or arbitrary data sources from a shared URL.
type Param = string | string[];
export function sqlStart(file?: Param, exampleId?: Param, team?: Param, opponent?: Param) {
  const asset = assets.find(a => a.file === file);
  if (team !== undefined || opponent !== undefined) {
    const pair = teamExample(exampleId, team, opponent);
    if (pair && asset) return { file: asset.file, example: pair, invalid: false };
    return { file: assets[0].file, example: sqlExamples[0], invalid: true };
  }
  const preset = sqlExamples.find(p => p.id === exampleId);
  const invalid = (file !== undefined && !asset) || (exampleId !== undefined && !preset);
  return {
    file: invalid || !asset ? assets[0].file : asset.file,
    example: invalid || !preset ? sqlExamples[0] : preset,
    invalid,
  };
}

export function sqlExampleLink(file: string, sql: string, sample?: SqlExample) {
  if (!assets.some(a => a.file === file)) return null;
  if (sample?.pair && sample.sql === sql) {
    const { measure, team, opponent } = sample.pair;
    return "/data/sql?" + new URLSearchParams({
      file, example: measure.id, team: team.code, opponent: opponent.code,
    });
  }
  const preset = sqlExamples.find(p => p.sql === sql);
  if (!preset) return null;
  return "/data/sql?" + new URLSearchParams({ file, example: preset.id });
}
