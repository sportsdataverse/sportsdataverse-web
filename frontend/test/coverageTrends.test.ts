import assert from "node:assert/strict";
import { test } from "node:test";
import { coverageTrends, usableRows } from "../lib/coverageTrends.ts";

test("recorded statistics zeroes and postponed score zeroes have different analytical uses", () => {
  const values = coverageTrends({ dataset: "nba-team-stats", field: "value" })!.rows;
  for (const { current } of values) {
    assert.equal(current.usable, 1380);
    assert.equal(current.audit?.zeroes, 90);
    assert.equal(current.audit?.excludedZeroes, 0);
  }
  const scores = coverageTrends({ dataset: "nba-schedule", field: "home_score" })!.rows;
  assert.deepEqual(scores.map(({ current: c }) => [c.missing, c.audit?.zeroes, c.usable]),
    [[0, 4, 1326], [0, 5, 1324], [0, 2, 1320]]);
  assert.equal(scores[1].change?.presencePoints, 0);
  assert.equal(scores[1].change?.movement, "Decline");
  assert.equal(scores[1].change?.shifted, true);
  assert.equal(scores[2].change, null);
});

test("volume and rate effects reconcile in either direction with a fixed baseline", () => {
  const select = (season: string, compare: string) => coverageTrends({
    dataset: "nba-schedule", field: "away_score", season, compare,
  })!.rows[0].change!;
  const a = select("2025", "2024"), b = select("2024", "2025");
  assert.equal(a.usableDelta, 4);
  assert.equal(a.rowDelta, 7);
  assert.equal(a.ratePoints, -b.ratePoints);
  for (const change of [a, b]) {
    assert.ok(Math.abs(change.volumeEffect + change.rateEffect - change.usableDelta) < 1e-9);
  }
  const season = coverageTrends({ field: "season", dataset: "nba-schedule" })!.rows[0];
  assert.equal(season.change?.movement, "Volume only");
});

test("unknown releases and invalid numeric evidence never collapse to measured zeroes", () => {
  const college = coverageTrends({ dataset: "mbb-rosters", field: "position_abbreviation" })!.rows;
  assert.deepEqual(college.map(r => r.current.usable), [null, 15209, null]);
  assert.equal(college[1].current.audit, null);
  assert.equal(college[1].current.missing, 14);
  const reported = { nonfinal: 2, invalid: 1, zeroes: 3, excludedZeroes: 2 };
  assert.equal(usableRows(4, reported)?.usable, 1);
  assert.equal(usableRows(3, reported), null);
  assert.equal(usableRows(4, { ...reported, excludedZeroes: 3 }), null);
  assert.equal(usableRows(4), null);
  assert.equal(usableRows(0, { nonfinal: 0, invalid: 0, zeroes: 0, excludedZeroes: 0 })?.usable, 0);
});
