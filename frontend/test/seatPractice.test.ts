import assert from "node:assert/strict";
import test from "node:test";
import { moveSeat, simulateMove } from "../lib/seatPractice.ts";

test("no audit access or tests for another club or a non-manager", () => {
  for (const actor of ["Lin", "Max", "Jo", "Bo"] as const) {
    assert.equal(moveSeat(actor, "Lin", "Sky"), null);
    assert.equal(simulateMove(actor, "Lin", "Sky"), null);
  }
});

test("retain an owner and cover every scheduled source before transfer", () => {
  assert.deepEqual(moveSeat("Sky", "Sky", "Lin")?.errors,
    ["North must retain an owner.", "Lin lacks Tracking for Shot chart."]);
  for (const to of [null, "Lin", "Max", "Bo", "Jo"] as const) {
    assert.ok(moveSeat("Sky", "Lin", to)?.errors.some(s => s.includes("no maintainer")));
    assert.equal(simulateMove("Sky", "Lin", to), null);
  }
});

test("old links recheck the seat even with an active share", () => {
  let clock = 0;
  const result = simulateMove("Sky", "Lin", "Sky", () => clock += 3);
  assert.deepEqual(result?.duties.map(d => d.job), ["Weekly recap"]);
  assert.deepEqual(result?.activeLinks, ["Shot chart"]);
  assert.deepEqual([result?.elapsedMs, result?.tabsChecked, result?.reopened], [3, 2, 0]);
  assert.equal(simulateMove("Sky", "Max", null)?.reopened, 0);
});
