import answers from "../content/recipeAnswers.json" with { type: "json" };
import { assets } from "./publicSql.ts";
import type { Recipe } from "./sqlRecipes.ts";
import type { Row } from "./workspaceQuery.ts";

export function expectedRows(file: string, recipe: Recipe): Row[] {
  if (!assets.some(a => a.file === file)) return [];
  const season = answers[file.slice(0, 4) as keyof typeof answers];
  if (!season) return [];
  const { id, column } = recipe;
  // Each season starts in team-code order. Stable sorting preserves the
  // query's alphabetical tiebreaker after rounding the displayed statistic.
  return [...season].sort((a, b) => id === "games" ? a.games - b.games : b[id] - a[id])
    .map(row => ({ team: row.team, games: row.games, [column]: row[id] }));
}

export function matchesAnswer(file: string, recipe: Recipe, rows: Row[], truncated: boolean) {
  const expected = expectedRows(file, recipe);
  return !truncated && expected.length > 0 && rows.length === expected.length
    && expected.every((answer, i) => Object.keys(rows[i]).length === Object.keys(answer).length
      && Object.entries(answer).every(([field, value]) => rows[i][field] === value));
}
