import assert from "node:assert/strict";
import test from "node:test";
import { compareSample, maxSample } from "../lib/compareSample.ts";
import { tutorialSample as games } from "../lib/publicTutorial.ts";

test("historical response validates both array and envelope without reflecting pasted data", () => {
  for (const body of [games, { data: games }]) {
    assert.deepEqual(compareSample(JSON.stringify(body), games), { matches: 3, differences: [] });
  }
  for (const text of ["{", "null", "{}", "[1,2,3,4]", " ".repeat(maxSample + 1)]) {
    assert.equal(typeof compareSample(text, games), "string");
  }
  const result = compareSample(JSON.stringify([{...games[2], away_score: "secret", home_score: 0}, games[2], null]), games);
  assert.ok(typeof result !== "string");
  assert.equal(result.matches, 1);
  assert.equal(result.differences.length, 7);
  assert.doesNotMatch(JSON.stringify(result), /secret/);
});

test("empty data and unidentified games leave every archived game missing", () => {
  for (const body of [[], [{ ...games[0], game_date: "2024-01-01" }]]) {
    const result = compareSample(JSON.stringify(body), games);
    assert.ok(typeof result !== "string");
    assert.equal(result.matches, 0);
    assert.equal(result.differences.filter(d => d.includes("missing")).length, 3);
  }
});
