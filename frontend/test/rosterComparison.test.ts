import assert from "node:assert/strict";
import test from "node:test";
import { compareRosters, findRosters, rosterCsv } from "../lib/rosterComparison.ts";
import { records } from "../lib/publicLookup.ts";

test("the archive compares unique name rows within a team and preserves each published lookup reference", () => {
  const teams = new Set<string>();
  const rows = new Set<string>();
  for (const r of records) {
    if (r.kind !== "Player") continue;
    const team = JSON.stringify([r.league, r.season, r.teams[0]]);
    teams.add(team);
    const key = JSON.stringify([team, r.name]);
    assert.ok(!rows.has(key), key);
    rows.add(key);
  }
  assert.equal(teams.size, 760);
  assert.equal(rows.size, 16425);
  const nba = compareRosters({})!;
  assert.deepEqual([nba.a.players.size, nba.b.players.size, nba.shared, nba.total, nba.flagged], [19, 16, 8, 27, 3]);
  for (const row of nba.rows) {
    if (row.refA) assert.equal(nba.a.players.get(row.player), row.refA);
    if (row.refB) assert.equal(nba.b.players.get(row.player), row.refB);
  }
});

test("all NBA club changes reconcile after reversing the two seasons", () => {
  const teams = findRosters(compareRosters({})!, "2025", "");
  assert.equal(teams.length, 30);
  for (const team of teams) {
    const options = { a: team, b: team };
    const first = compareRosters(options)!;
    const reverse = compareRosters({ ...options, yearA: "2026", yearB: "2025" })!;
    assert.equal(first.total, first.a.players.size + first.b.players.size - first.shared);
    assert.equal(first.shared, reverse.shared);
    assert.deepEqual(first.rows.map(r => [r.refA, r.refB]), reverse.rows.map(r => [r.refB, r.refA]));
    const delta = compareRosters({ ...options, sample: "A only" })!;
    assert.equal(delta.rows.length, first.a.players.size - first.shared);
    assert.equal(delta.total, first.total);
    assert.equal(delta.shared, first.shared);
  }
});

test("college search folds accents, but repeated exact names keep both records and a multiple-team flag", () => {
  const college = compareRosters({ league: "MBB", name: " aj SMITH ", sample: "Both", repeated: "1" })!;
  assert.deepEqual(college.years, ["2025"]);
  assert.equal(findRosters(college, "2025", "").length, 700);
  assert.deepEqual(findRosters(college, "2025", "SAN JOSE"), ["San José State Spartans"]);
  assert.equal(college.rows.length, 1);
  const [row] = college.rows;
  assert.equal(row.player, "AJ Smith");
  assert.equal(row.countA, 2);
  assert.equal(row.countB, 2);
  assert.ok(row.refA && row.refB && row.refA !== row.refB);
  assert.ok(row.flagged);
  assert.equal(college.total, 32);
});

test("reject unknown or repeated input, identical rosters and league-season mismatches", () => {
  for (const bad of [{ yearB: "2025" }, { yearA: "2024" }, { league: "NBA", a: "Charleston Cougars" },
    { league: "MBB", yearA: "2026" }, { league: "NFL" }, { name: ["John", "Jane"] },
    { sample: "transfer" }, { repeated: "0" }, { name: "a".repeat(65) }]) {
    assert.equal(compareRosters(bad), null);
  }
  assert.equal(rosterCsv(new URLSearchParams("a=A&a=B")), null);
  assert.equal(rosterCsv(new URLSearchParams("name=missing-example")), null);
});

test("download uses all filtered pages, supported source URLs and no free-text filters", () => {
  const raw = rosterCsv(new URLSearchParams("namesPage=2&q=evil"))!;
  assert.equal(raw.split("\r\n").length, 28);
  assert.doesNotMatch(raw, /evil/);
  assert.match(raw, /rosters_2025.csv/);
  assert.match(raw, /rosters_2026.csv/);
  assert.match(raw, /ESPN via SportsDataverse/);
  const college = rosterCsv(new URLSearchParams("league=MBB&sample=Both"))!;
  assert.equal(college.split("\r\n").length, 2);
  assert.match(college, /AJ Smith/);
  assert.match(college, /Identity unverified/);
  assert.match(college, /espn_mens_college_basketball_rosters/);
});
