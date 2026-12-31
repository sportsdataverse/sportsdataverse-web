import test from "node:test";
import assert from "node:assert/strict";
import { checkReplay, compatible, lintManifest, orderedSteps } from "../lib/replayChecks.ts";

const study = {
  version: 1 as const, question: "Who?", population: "Sample", exclusions: "None", seed: null, parameters: [],
  inputs: [{ label: "source", source: "Scores", edition: "2027", hash: "a".repeat(64) }],
  steps: [
    { id: "sum", revision: "1.1.0", requires: ["clean"], rows: 1 },
    { id: "clean", revision: "1.10.0", requires: ["source"], rows: 4 },
  ],
  measures: [{ name: "score", unit: "points", value: 1, decimals: 1, formula: "sum", tolerance: 0.1 }],
};
function evidence() {
  return { hashes: new Map([["source", study.inputs[0].hash]]), revisions: new Map([["clean", "1.10.0"], ["sum", "1.2.0"]]),
    counts: new Map([["sum", "1"], ["clean", "4"]]), measures: new Map([["score", "1.1"]]) };
}

test("Report all missing fields and block cycles before replay", () => {
  assert.equal(lintManifest({}).length, 9);
  assert.ok(lintManifest({ ...study, inputs: [null], measures: [null], steps: [null] }).length >= 14);
  assert.deepEqual(lintManifest(study), []);
  const cyclic = structuredClone(study);
  cyclic.steps[1].requires = ["sum"];
  assert.match(lintManifest(cyclic).join(), /Circular/);
  assert.equal(compatible("1.9.1", "1.10.0"), false);
});

test("Replay sorts a copy, compares decimal boundaries and isolates the original study", () => {
  const before = JSON.stringify(study);
  assert.equal(orderedSteps(study)[0].id, "clean");
  const e = evidence();
  assert.equal(checkReplay(study, e).reproducible.length, 4);
  e.measures.set("score", "1.101");
  assert.equal(checkReplay(study, e).changed[0].name, "score");
  assert.equal(JSON.stringify(study), before);
});

test("Start at the first missing or changed dependency, never count downstream as verified", () => {
  const e = evidence();
  e.counts.set("clean", "3");
  const mismatch = checkReplay(study, e);
  assert.equal(mismatch.restart?.name, "clean");
  assert.equal(mismatch.unresolved.length, 2);
  e.hashes.set("source", "b".repeat(64));
  assert.equal(checkReplay(study, e).restart?.reason, "Hash mismatch");
  assert.equal(checkReplay(study, e).reproducible.length, 0);
  e.hashes.clear();
  assert.equal(checkReplay(study, e).unresolved.length, 4);
});
