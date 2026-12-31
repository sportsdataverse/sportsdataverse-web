import assert from "node:assert/strict";
import { test } from "node:test";
import { compareRosters } from "../lib/rosterComparison.ts";
import { continuity, spellingPreview } from "../lib/rosterListings.ts";

test("approved releases reconcile raw listings and exact positions before name filters", () => {
  const nba = continuity(compareRosters({ name: "absent" })!)!;
  assert.deepEqual(nba.sides.map(s => [s.selected.length, s.all.length, s.multiTeam, s.missing, s.absent.length]),
    [[19, 672, 86, 0, 0], [16, 537, 0, 0, 0]]);
  assert.deepEqual(nba.groups.map(g => [g.position, g.shared]), [["C", 1], ["F", 2], ["G", 5], ["SF", 0]]);
  const college = continuity(compareRosters({ league: "MBB" })!)!;
  const [a] = college.sides;
  assert.equal(a.all.length + a.excluded, a.side.season.source.rowCount);
  assert.deepEqual([a.excluded, a.repeats, a.multiTeam, a.missing], [2, 5, 315, 14]);
  assert.equal(college.normalized, 1);
  assert.equal(college.groups.reduce((n, g) => n + g.shared, 0), 0);
});

test("variant preview preserves spelling, spacing and punctuation differences", () => {
  const result = spellingPreview(["Rémy  Doe", "Remy Doe", "A.B."], [" Remy Doe", "AB"]);
  assert.equal(result.normalized, 1);
  assert.deepEqual([...result.variants[0]], ["Rémy  Doe", "Remy Doe", " Remy Doe"]);
});
