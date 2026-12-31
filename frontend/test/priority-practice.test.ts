import assert from "node:assert/strict";
import test from "node:test";
import { exercise, nextRead, recovery } from "../lib/pagePractice.ts";

const task = exercise("", false);
test("a dry run anticipates the third-read wait and leaves a spare call", () => {
  const plan = recovery(task, []);
  assert.deepEqual(plan.steps.map(s => [s.minute, s.offset]), [[1, 0], [1, 10], [2, 20]]);
  assert.equal(plan.spare, 1);
  assert.deepEqual(plan.remaining, []);
});

test("recovery honors an exact pending retry and reports unreachable gaps", () => {
  const page = { offset: 2, limit: 3 };
  let run = nextRead(task, [], page);
  run = nextRead(task, run, page);
  run = nextRead(task, run, { offset: 3, limit: 2 });
  const plan = recovery(task, run);
  assert.equal(run.length, 3);
  assert.deepEqual(plan.steps.map(s => [s.action, s.offset, s.limit, s.repeats]),
    [["Retry", 3, 2, 2], ["Read", 0, 10, 3]]);
  assert.equal(plan.remaining.length, 20);
});
