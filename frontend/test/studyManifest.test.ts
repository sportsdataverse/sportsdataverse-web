import assert from "node:assert/strict";
import test from "node:test";
import { draftStudy, exampleDraft, exampleStudy, citations } from "../lib/studyManifest.ts";

test("checkpoint, hash, formula precision, origins and seed survive brief preparation", () => {
  assert.deepEqual(draftStudy(exampleDraft), exampleStudy);
  const d = draftStudy({ ...exampleDraft, seed: "", parameters: "overtime,no,default" });
  assert.equal(d.seed, null);
  assert.equal(d.parameters[0].override, false);
});

test("publication rejects missing questions, invalid provenance and omitted checkpoints", () => {
  for (const change of [{ question: " " }, { steps: "sum,1.0.0,scores," }, { parameters: "one,two,maybe" },
    { exclusions: "see /home/private/a.csv" }]) assert.throws(() => draftStudy({ ...exampleDraft, ...change }));
});

test("replace source paths and deduplicate source editions", () => {
  for (const path of ["C:\\private\\games.csv", "/home/private/games.csv", "\\\\host\\games.csv"]) {
    const draft = draftStudy({ ...exampleDraft, inputs: exampleDraft.inputs.replace("Sample scores", path) });
    assert.equal(draft.inputs[0].source, "scores");
    const [s] = draft.inputs;
    assert.deepEqual(citations({ ...draft, inputs: [s, { ...s, label: "other" }, { ...s, edition: "2025" }] }),
      ["scores · 2024.1", "scores · 2025"]);
  }
});
