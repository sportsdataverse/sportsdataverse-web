import assert from "node:assert/strict";
import { test } from "node:test";
import { compareRosters } from "../lib/rosterComparison.ts";
import { continuity } from "../lib/rosterListings.ts";
import { identityAudit, identityCsv } from "../lib/rosterIdentity.ts";

const load = (league = "NBA") => continuity(compareRosters({ league })!)!.sides;

test("Boston confirms eight pairs, college names alone confirm none and leagues cannot mix", () => {
  const nba = load(), college = load("MBB");
  const result = identityAudit(nba)!;
  assert.equal(result.confirmed, 8);
  assert.deepEqual(result.eligible, [19, 16]);
  assert.equal(identityAudit(college)!.confirmed, 0);
  assert.equal(identityAudit([nba[0], college[1]]), null);
});

test("missing, conflicting and duplicated keys stay unlinked while other-team listings remain distinct", () => {
  const [a, b] = load();
  const player = { ...a.selected[0], group: 1 };
  const next = { ...player, ref: "other" };
  function compare(rows: typeof player[]) {
    return identityAudit([{ ...a, selected: [player], all: [player] },
      { ...b, selected: rows.filter(r => r.team === player.team), all: rows }])!;
  }
  assert.equal(compare([{ ...next, group: 0 }]).confirmed, 0);
  assert.equal(compare([{ ...next, name: "Conflict" }]).audit[0][0].conflict, true);
  assert.equal(compare([next, next]).confirmed, 0);
  const other = compare([next, { ...next, team: "Another team", ref: "another" }]);
  assert.equal(other.confirmed, 1);
  assert.ok(other.audit[1][0].multi);
});

test("the complete audit exports only public references, provenance and decisions", () => {
  const raw = identityCsv(new URLSearchParams())!;
  assert.equal(raw.split("\r\n").length, 36);
  assert.equal(raw.split("Same ESPN roster identifier").length - 1, 16);
  assert.match(raw, /espn_nba_rosters v1/);
  assert.match(raw, /lookup\?record=/);
  assert.doesNotMatch(raw, /athlete_id|email|phone|Jayson Tatum|birth_date|group/i);
  assert.equal(identityCsv(new URLSearchParams("name=private")), null);
});
