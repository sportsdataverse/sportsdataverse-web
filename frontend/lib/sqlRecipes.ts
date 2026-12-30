// Only authored queries are shared. The source has one row per team and
// statistic. Each join puts another measure beside that team's sample size.
function metric(column: string, expression: string, fields: Record<string, string>) {
  const joins = Object.entries(fields).map(([alias, field]) =>
    `JOIN stats ${alias} ON ${alias}.team_abbreviation = g.team_abbreviation
  AND ${alias}.stat_name = '${field}'`);
  return { column, sql: `SELECT g.team_abbreviation AS team, g.value AS games,
       round(${expression}, 2) AS ${column}
FROM stats g
${joins.join("\n")}
WHERE g.stat_name = 'gamesPlayed'
ORDER BY ${column} DESC, team` };
}

export const recipes = [
  { id: "games", name: "Games reported", column: "games", sql: `SELECT team_abbreviation AS team, value AS games
FROM stats
WHERE stat_name = 'gamesPlayed'
ORDER BY games, team` },
  { id: "threes", name: "Threes per game",
    ...metric("threes_per_game", "made.value / nullif(g.value, 0)", { made: "threePointFieldGoalsMade" }) },
  { id: "events", name: "Steals and blocks",
    ...metric("events_per_game", "(s.value + b.value) / nullif(g.value, 0)", { s: "steals", b: "blocks" }) },
  { id: "mix", name: "Three-point mix",
    ...metric("three_attempt_pct", "100.0 * arc.value / nullif(fga.value, 0)",
      { arc: "threePointFieldGoalsAttempted", fga: "fieldGoalsAttempted" }) },
  { id: "arc", name: "Points from threes",
    ...metric("three_point_share_pct", "300.0 * arc.value / nullif(pts.value, 0)",
      { arc: "threePointFieldGoalsMade", pts: "points" }) },
  { id: "line", name: "Free throw points",
    ...metric("free_throw_share_pct", "100.0 * ft.value / nullif(pts.value, 0)",
      { ft: "freeThrowsMade", pts: "points" }) },
  { id: "pressure", name: "Free throw rate",
    ...metric("fta_per_100_fga", "100.0 * fta.value / nullif(fga.value, 0)",
      { fta: "freeThrowsAttempted", fga: "fieldGoalsAttempted" }) },
  { id: "assisted", name: "Assisted baskets",
    ...metric("assisted_pct", "100.0 * ast.value / nullif(fg.value, 0)",
      { ast: "assists", fg: "fieldGoalsMade" }) },
  { id: "boards", name: "Offensive board mix",
    ...metric("offensive_share_pct", "100.0 * offreb.value / nullif(reb.value, 0)",
      { offreb: "offensiveRebounds", reb: "totalRebounds" }) },
  { id: "efg", name: "Effective FG%",
    ...metric("effective_fg_pct", "100.0 * (fg.value + 0.5 * arc.value) / nullif(fga.value, 0)",
      { fg: "fieldGoalsMade", arc: "threePointFieldGoalsMade", fga: "fieldGoalsAttempted" }) },
] as const;

export type Recipe = typeof recipes[number];

export function lessonLink(file: string, recipe: Recipe) {
  return "/data/recipes?" + new URLSearchParams({ file, example: recipe.id });
}
