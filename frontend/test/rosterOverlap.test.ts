import assert from "node:assert/strict";
import test from "node:test";
import { compareRosters, rosterCsv, rosterOverlap } from "../lib/rosterComparison.ts";

test("league overlap uses the exact-name union and independently removes multi-team spellings", () => {
  const report = compareRosters({ name: "nothing matches" })!;
  const teams = rosterOverlap(report);
  assert.equal(teams.length, 30);
  const boston = teams.find(t => t.team === "Boston Celtics")!;
  assert.deepEqual([boston.both, boston.distinct, boston.single_team_distinct], [8, 27, 24]);
  const reverse = rosterOverlap(compareRosters({ yearA: "2026", yearB: "2025" })!);
  for (const [i, t] of teams.entries()) {
    assert.equal(t.rank, 1 + teams.filter(o => o.overlap > t.overlap).length);
    assert.equal(t.distinct, t.both + t.only_first + t.only_second);
    assert.equal(t.only_first, reverse[i].only_second);
    assert.equal(t.single_team_overlap, reverse[i].single_team_overlap);
    const rows = compareRosters(new URL(t.url, "https://example.com").searchParams)!.rows;
    assert.equal(t.single_team_shared, rows.filter(r => !r.flagged && r.group === "Both").length);
  }
});

test("team export requires two seasons and rejects ambiguous filters", () => {
  for (const query of ["detail=bad", "detail=overlap&detail=overlap", "detail=overlap&league=MBB", "detail=overlap&sample=Both"])
    assert.equal(rosterCsv(new URLSearchParams(query)), null);
  const file = rosterCsv(new URLSearchParams("detail=overlap"))!;
  assert.equal(file.split("\r\n").length, 31);
  assert.match(file, /"Boston Celtics","2025","2026","8","27","11","8"/);
});
