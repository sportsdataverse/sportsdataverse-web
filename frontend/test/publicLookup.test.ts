import { test } from "node:test";
import assert from "node:assert/strict";
import { leagues, lookup, records } from "../lib/publicLookup.ts";

test("duplicate player names stay separate by team and season", () => {
  const matches = lookup(new URLSearchParams("q=AJ+Smith&league=MBB&season=2025&kind=Player"));
  assert.deepEqual(matches.map(r => r.teams[0]), ["Charleston Cougars", "James Madison Dukes"]);
  assert.equal(lookup(new URLSearchParams("q=aj+smith&team=Charleston")).length, 1);
  assert.ok(leagues.includes("NBA") && leagues.includes("MBB"));
  assert.equal(new Set(records.map(r => r.ref)).size, records.length);
  assert.doesNotMatch(JSON.stringify(records), /athlete_id|team_id|game_id|provider_id/);
});

test("only played games appear, date filters exclude rosters and same-date games remain distinct", () => {
  assert.equal(lookup(new URLSearchParams("kind=Game&season=2025")).length, 1324);
  const final = lookup(new URLSearchParams("team=Thunder&date=2025-06-22"));
  assert.equal(final.length, 1);
  assert.deepEqual(final[0].scores, [91, 103]);
  assert.equal(lookup(new URLSearchParams("date=2026-02-15&team=Stripes&q=Team+Stars")).length, 2);
  const rescheduled = lookup(new URLSearchParams("q=Bucks+at+New+Orleans&season=2025"));
  assert.deepEqual(rescheduled.map(r => r.date), ["2025-04-06"]);
  assert.deepEqual(lookup(new URLSearchParams("league=private")), []);
});
