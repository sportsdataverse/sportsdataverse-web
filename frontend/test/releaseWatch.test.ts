import { test } from "node:test";
import assert from "node:assert/strict";
import { readWindow, watchCandidates, watchList, type Rule } from "../lib/releaseWatch.ts";

const rule: Rule = { dataset: "nba-team-stats", season: 2025, column: "value",
  points: 5, quietHours: 12, paused: false, revisions: true };
const old = { dataset: rule.dataset, season: rule.season, revision: "v1", status: "verified",
  rows: 20, filled: { value: 14 }, studies: ["Study"] };
function snapshot(day: number, editions: unknown[]) {
  return JSON.stringify({ at: "2026-05-0" + day + "T00:00:00Z", editions });
}
function change(current: object[], previous: object[] = [old], settings = rule) {
  return watchCandidates([settings], readWindow(snapshot(1, previous), snapshot(2, current))!)[0];
}

test("column coverage uses unrounded percentage points and requires two known denominators", () => {
  const next = { ...old, rows: 100, filled: { value: 75 } };
  assert.equal(change([next]).checks[0].match, false);
  for (const n of [64, 76]) assert.equal(change([{ ...next, filled: { value: n } }]).checks[0].match, true);
  assert.equal(change([{ ...next, rows: 0, filled: { value: 0 } }]).checks[0].match, false);
  assert.equal(change([{ ...next, filled: {} }]).checks[0].match, false);
});

test("new seasons, revisions and withdrawals have distinct evidence requirements", () => {
  const first = { ...old, status: "first" };
  const revised = { ...old, revision: "v2" };
  assert.equal(change([first], []).checks[1].match, true);
  assert.equal(change([first], [first]).checks[1].match, false);
  assert.equal(change([old], []).checks.some(c => c.match), false);
  assert.equal(change([revised]).checks[2].match, true);
  assert.equal(change([{ ...revised, status: "pending" }]).checks.some(c => c.match), false);
  assert.equal(change([], [old]).checks.some(c => c.match), false);
  const removed = change([{ ...old, status: "withdrawn", studies: [] }]);
  assert.equal(removed.checks[3].match, true);
  assert.deepEqual(removed.studies, ["Study"]);
  for (const mode of [{ paused: true }, { revisions: false }]) {
    assert.ok(change([revised], [old], { ...rule, ...mode }).checks.every(c => !c.match));
  }
});

test("revocation excludes both sides of a release and dependencies", () => {
  const blocked = { ...old, status: "revoked" };
  for (const file of [change([old], [blocked]), change([blocked])]) {
    assert.ok(file.checks.every(c => !c.match));
    assert.doesNotMatch(JSON.stringify(file), /Study|v1/);
  }
});

test("portable watch rules reject extra identifiers and snapshots reject duplicate and malformed editions", () => {
  assert.deepEqual(watchList.parse([{ ...rule, points: 1.23 }])[0].points, 1.23);
  for (const list of [[rule, rule], [{ ...rule, owner: "x" }], [{ ...rule, column: "email" }]]) {
    assert.equal(watchList.safeParse(list).success, false);
  }
  const a = snapshot(1, [old]);
  for (const invalid of ["{}", a, snapshot(2, [old, old]), snapshot(2, [{ ...old, rows: 13 }])]) {
    assert.equal(readWindow(a, invalid), null);
  }
});
