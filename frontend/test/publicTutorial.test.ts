import test from "node:test";
import assert from "node:assert/strict";
import { archivedGames, sampleCsv, withOutcome } from "../lib/tutorialScores.ts";
import { tutorialRelease } from "../lib/firstProject.ts";
import { license } from "../lib/publicData.ts";
import { dictionary, examples, fields, sampleSource, tutorialSample, tutorialUrl } from "../lib/publicTutorial.ts";
import { TIERS } from "../lib/tiers.ts";

test("four historical requests share the verified schedule fields and a bounded Free page", () => {
  const url = new URL(tutorialUrl());
  assert.equal(url.pathname, "/v1/mbb/schedule");
  assert.deepEqual(url.searchParams.get("select")?.split(","), fields);
  assert.ok(Number(url.searchParams.get("limit")) <= TIERS.free.maxRows!);
  assert.deepEqual(fields, dictionary.map(f => f.Field));
  for (const row of tutorialSample) assert.deepEqual(Object.keys(row), fields);
  assert.equal(tutorialSample[0].home_score - tutorialSample[0].away_score, 32);
  assert.equal(Object.keys(examples).length, 4);
  for (const code of Object.values(examples)) {
    assert.ok(code.includes(tutorialUrl()));
    assert.match(code, /SDV_API_KEY/);
    assert.doesNotMatch(code, /sdv_[a-z0-9]{10}|Bearer [a-z0-9]{8}/i);
  }
  url.searchParams.set("offset", "3");
  assert.equal(url.href, tutorialUrl(3));
});

test("archived outcomes keep home minus away signed and reject unusable scores", () => {
  assert.deepEqual(archivedGames.map(game => [game["Home margin"], game.Winner]), [
    [32, "Hampton Pirates"], [-7, "Northern Iowa Panthers"], [-11, "Nebraska Cornhuskers"],
  ]);
  const game = { ...tutorialSample[0], home_score: 0, away_score: 0 };
  assert.equal(withOutcome(game).Winner, "Tie");
  assert.equal(withOutcome(game)["Home margin"], 0);
  for (const score of [-1, 2.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    for (const field of ["home_score", "away_score"]) {
      const invalid = withOutcome({ ...game, [field]: score });
      assert.equal(invalid.Winner, null);
      assert.equal(invalid["Home margin"], null);
    }
  }
});

test("the CSV carries archived games, outcomes and provenance on every row", () => {
  const [header, ...rows] = sampleCsv.trimEnd().split(/\r?\n/);
  assert.equal(header, '"game_date","away_display_name","away_score","home_display_name","home_score","Home margin","Winner","season","source","sha256","attribution","license"');
  assert.equal(rows.length, tutorialSample.length);
  for (const [i, row] of rows.entries()) {
    const expected = [...Object.values(tutorialSample[i]), archivedGames[i]["Home margin"],
      archivedGames[i].Winner, 2025, sampleSource, tutorialRelease, "ESPN via SportsDataverse", license];
    assert.equal(row, expected.map(value => '"' + value + '"').join(","));
  }
});
