import { SITE } from "./metadata.ts";
import { assets } from "./publicSql.ts";
import { license } from "./publicData.ts";
import { expectedRows } from "./recipeAnswers.ts";
import { sqlExampleLink } from "./sqlExamples.ts";
import { lessonLink, recipes, type Recipe } from "./sqlRecipes.ts";
import { sampleNote } from "./sqlTeams.ts";
import { csv } from "./workspaceQuery.ts";

const lessons: Record<Recipe["id"], [string, string]> = {
  games: ["How many games does each team report?",
    "Filter to gamesPlayed and sort from the smallest sample up. Check for uneven samples before comparing totals."],
  threes: ["Which team made the most threes per game?",
    "Divide made threes by games played. This measures scoring volume from deep. Shooting accuracy also needs attempts."],
  events: ["Which team recorded the most steals and blocks per game?",
    "Add steals and blocks, then divide by games played. These events can happen on the same possession and do not measure defensive efficiency."],
  mix: ["What percentage of each team's field goal attempts came from behind the arc?",
    "Divide three-point attempts by all field goal attempts and multiply by 100. Free throws are excluded."],
  arc: ["What percentage of points came from three-pointers?",
    "Each made three contributes three points. Divide those points by total scoring and multiply by 100."],
  line: ["What percentage of points came from the free throw line?",
    "Each made free throw contributes one point. Divide makes by total points and multiply by 100."],
  pressure: ["How many free throws did each team attempt per 100 field goal attempts?",
    "Scale the ratio of free throw attempts to field goal attempts by 100. Several free throws can come from one foul."],
  assisted: ["What percentage of made baskets had an assist?",
    "Divide assists by made field goals and multiply by 100. Free throws do not count as baskets."],
  boards: ["What percentage of each team's rebounds came on offense?",
    "Divide offensive rebounds by the team's total rebounds and multiply by 100. Estimating the share of available offensive rebounds would also require opponent data."],
  efg: ["How efficiently did teams shoot after accounting for the extra value of a three?",
    "Effective field goal percentage adds half a make for each made three before dividing field goals made by attempts and multiplying by 100. It excludes free throws."],
};

export type LessonSearch = Partial<Record<"file" | "example", string | string[]>>;

export function lesson({ file = "2025.csv", example = "efg" }: LessonSearch) {
  const asset = assets.find(a => a.file === file);
  const recipe = recipes.find(r => r.id === example);
  if (!asset || !recipe) return null;
  const [question, explanation] = lessons[recipe.id];
  const note = sampleNote(asset.file, "", "");
  const path = lessonLink(asset.file, recipe);
  const editor = sqlExampleLink(asset.file, recipe.sql)!;
  const rows = expectedRows(asset.file, recipe);
  const name = "sdv-" + recipe.id + "-" + asset.file.replace(".", "-");
  const download = "/data/recipes/answers.csv?" + new URLSearchParams({ file: asset.file, example: recipe.id });
  const worksheet = [
    "# " + recipe.name + " · " + asset.file, "", question, explanation, note, "",
    "[Open in SQL Explorer](" + SITE + editor + ")", "",
    "```sql", recipe.sql, "```", "",
    "## Checks", "", "- [ ] Compare all 30 rows with the [answer key](" + SITE + download + ").",
    "- [ ] Review the [recipe notes](" + SITE + path + ").",
    "- [ ] Inspect the game counts before interpreting the result.", "",
    "Derived from ESPN via SportsDataverse · CC BY 4.0 · " + license,
    "Source · " + asset.url, "SHA-256 · " + asset.digest,
  ].join("\n");
  return { asset, recipe, path, editor, rows, name, download, worksheet, note, question, explanation };
}

export function answerCsv(search: URLSearchParams) {
  const guide = search.getAll("example").length === 1 && search.getAll("file").length === 1
    ? lesson({ example: search.get("example")!, file: search.get("file")! }) : null;
  if (!guide) return new Response("Choose a published file and recipe.", { status: 404 });
  const { asset, rows, name } = guide;
  const body = csv(rows.map(row => ({
    ...row, file: asset.file, source: asset.url, sha256: asset.digest,
    attribution: "Derived from ESPN via SportsDataverse", license,
  })));
  return new Response(body, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="' + name + '-answers.csv"',
    "X-Content-Type-Options": "nosniff",
  } });
}
