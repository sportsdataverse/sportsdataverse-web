import assert from "node:assert/strict";
import test from "node:test";
import { reviewReceipt } from "./review-receipt.mjs";

const head = "a".repeat(40), base = "b".repeat(40);
const capture = {
  pr: 123, head, base, complete: true, changesRequested: false, commits: [head],
  requiredChecks: ["lib"],
  checks: [
    { id: 42, name: "lib", status: "completed", conclusion: "success", head },
    { id: 43, name: "evidence", status: "in_progress", conclusion: null, head },
  ],
  reviewers: [
    { name: "review A", result: "quota", head },
    { name: "review B", result: "skipped", head },
    { name: "review C", result: "cancelled", head: base },
  ],
  threads: [{
    id: "T1", resolved: true, accepted: true, patch: head,
    comments: [{ id: 123, commit: base }, { id: 124, commit: head }],
  }],
  changedRoutes: ["/data/budget"], journeys: [{ route: "/data/budget", head, passed: true }],
  rounds: ["Access", "Failures", "Counts", "Structure", "Interaction"].map((note, i) => ({
    round: i + 1, base, head, note,
  })),
  example: { operation: "pages", inputs: [1001, 1000], expected: 2 },
  recommendation: "approve", rationale: "Tested the public job planner and reconciled page counts.",
};

test("advisory work and absent reviewers stay visible without inventing bot approval", () => {
  const r = reviewReceipt(capture);
  assert.equal(r.recommendation, "approve");
  assert.deepEqual(r.checks.map(c => c.required), [true, false]);
  assert.deepEqual(r.reviewers.map(v => v.result), ["quota", "skipped", "cancelled"]);
  assert.equal(r.reviewers[2].stale, true);
  assert.equal(r.threads[0].patch, head);
  assert.deepEqual(r.threads[0].comments.map(c => c.stale), [true, false]);
  assert.equal(r.example.actual, 2);
});

test("hold reopening and missing or outdated review evidence independently", () => {
  const receipt = reviewReceipt({
    ...capture, complete: false, changesRequested: true,
    rounds: [{ ...capture.rounds[0], base: head }, ...capture.rounds.slice(1, 4)],
    requiredChecks: ["evidence", "required"],
    threads: [{ ...capture.threads[0], resolved: false, previouslyResolved: true, patch: base }],
    journeys: [{ ...capture.journeys[0], head: base }], example: { ...capture.example, expected: 1 },
  });
  assert.equal(receipt.recommendation, "hold");
  assert.deepEqual(receipt.uncovered, ["/data/budget"]);
  for (const reason of ["round 1", "round 5", "Reopened", "Missing patch", "evidence reported",
    "ambiguous required", "calculation differs", "capture incomplete", "change requests"]) {
    assert.ok(receipt.holds.some(h => h.includes(reason)), reason);
  }
});

test("bad revisions, ambiguous checks and missing explicit recommendations cannot approve", () => {
  assert.throws(() => reviewReceipt({ ...capture, head: "abc" }));
  assert.throws(() => reviewReceipt({ ...capture, requiredChecks: null }));
  for (const partial of [
    { checks: [{ ...capture.checks[0], head: base }] },
    { checks: [...capture.checks, capture.checks[0]] },
    { recommendation: "hold" }, { rationale: " " }, { journeys: [] },
  ]) assert.equal(reviewReceipt({ ...capture, ...partial }).recommendation, "hold");
});
