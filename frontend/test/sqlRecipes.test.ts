import assert from "node:assert/strict";
import test from "node:test";
import { SITE } from "../lib/metadata.ts";
import { assets, previewSql } from "../lib/publicSql.ts";
import { releases } from "../lib/publicQuality.ts";
import { expectedRows, matchesAnswer } from "../lib/recipeAnswers.ts";
import { answerCsv, lesson } from "../lib/recipeGuide.ts";
import { sqlExamples, sqlStart } from "../lib/sqlExamples.ts";
import { recipes } from "../lib/sqlRecipes.ts";
import { sqlTeams } from "../lib/sqlTeams.ts";

test("ten recipes reach all six files with a reviewed example, a linked worksheet and a bounded SELECT", () => {
  assert.equal(recipes.length, 10);
  assert.equal(new Set(sqlExamples.map(r => r.id)).size, sqlExamples.length);
  for (const { file, url, digest } of assets) for (const recipe of recipes) {
    const guide = lesson({ file, example: recipe.id })!;
    const params = new URL(guide.editor, SITE).searchParams;
    assert.deepEqual(sqlStart(params.get("file")!, params.get("example")!), { file, example: recipe, invalid: false });
    assert.match(previewSql(recipe.sql), /LIMIT 250$/);
    assert.ok(guide.worksheet.includes(recipe.sql));
    for (const link of [guide.editor, guide.path, guide.download, url, digest]) assert.ok(guide.worksheet.includes(link));
    if (file.startsWith("2026")) {
      assert.match(guide.note, /4–82/);
      assert.ok(guide.worksheet.includes(guide.note));
    } else assert.equal(guide.note, "");
  }
});

test("each answer has 30 distinct teams, ordered values and reported sample sizes", () => {
  for (const { file, digest } of assets) {
    const year = Number(file.slice(0, 4));
    if (file.endsWith(".csv"))
      assert.equal(releases.find(r => r.slug === "nba-team-stats" && r.year === year)?.sha256, digest);
    for (const recipe of recipes) {
      const rows = expectedRows(file, recipe);
      assert.equal(rows.length, 30);
      assert.deepEqual(new Set(rows.map(r => r.team)), new Set(sqlTeams.map(t => t.code)));
      assert.equal(rows.filter(r => r.games === 82).length, year === 2026 ? 14 : 30);
      for (const [i, r] of rows.entries()) {
        assert.ok(Number.isFinite(r[recipe.column]));
        if (!i) continue;
        const prev = rows[i - 1];
        const change = Number(r[recipe.column]) - Number(prev[recipe.column]);
        assert.ok(recipe.id === "games" ? change >= 0 : change <= 0);
        if (change === 0) assert.ok(String(prev.team) < String(r.team));
      }
      assert.ok(matchesAnswer(file, recipe, rows, false));
      assert.ok(!matchesAnswer(file, recipe, rows.slice(1), false));
      assert.ok(!matchesAnswer(file, recipe, rows, true));
      assert.ok(!matchesAnswer(file, recipe, rows.toReversed(), false));
      rows[29][recipe.column] = null;
      assert.ok(!matchesAnswer(file, recipe, rows, false));
    }
  }
});

test("a published 2025 example checks effective FG percentage using makes and attempts", () => {
  const guide = lesson({})!;
  const boston = guide.rows.find(row => row.team === "BOS")!;
  assert.equal(boston.games, 82);
  assert.equal(boston.effective_fg_pct, Number((100 * (3413 + 1457 / 2) / 7382).toFixed(2)));
  assert.deepEqual(guide.rows[0], { team: "CLE", games: 82, effective_fg_pct: 57.81 });
});

test("an answer download identifies the selected file, digest, metric and credit", async () => {
  for (const { file, url, digest } of assets) for (const recipe of recipes) {
    const guide = lesson({ file, example: recipe.id })!;
    const response = answerCsv(new URL(guide.download, SITE).searchParams);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-disposition"), 'attachment; filename="' + guide.name + '-answers.csv"');
    const [head, ...rows] = (await response.text()).split("\r\n");
    assert.ok(head.includes(recipe.column));
    assert.equal(rows.length, 30);
    assert.ok(rows.every(r => r.includes(digest) && r.includes(url) && r.includes("ESPN via SportsDataverse")));
  }
});

test("invalid, duplicate and missing download keys cannot select another recipe or source", () => {
  for (const search of ["", "file=2025.csv", "example=arc", "file=x&example=arc", "file=2026.csv&example=unknown",
    "file=2025.csv&file=2025.csv&example=arc", "file=2025.parquet&example=efg&example=arc"]) {
    assert.equal(answerCsv(new URLSearchParams(search)).status, 404);
  }
  assert.equal(lesson({ example: ["games", "efg"] }), null);
  assert.equal(lesson({ file: ["2024.csv"] }), null);
  assert.equal(lesson({ file: "other.csv" }), null);
  assert.equal(lesson({ example: "SELECT * FROM stats" }), null);
  assert.equal(matchesAnswer("other", recipes[0], [], false), false);
});
