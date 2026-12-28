import test from "node:test";
import assert from "node:assert/strict";
import { comparisons, example } from "../lib/revisionView.ts";
test("late correction, provenance and explicit gap", () => {
  const [v] = comparisons(example, Infinity);
  assert.equal(v.start, example[0].versions[0].published);
  assert.deepEqual(v.rows[0], {
    field: "points",
    before: 18,
    after: 19,
    status: "Corrected",
  });
  assert.equal(v.rows[1].status, "Coverage gap");
  assert.deepEqual(comparisons(example, Date.parse(v.start)), []);
});
test("apply restrictions to both sides before rendering", () => {
  for (const i of [0, 1]) {
    const copy = structuredClone(example);
    copy[0].versions[i].available = ["assists"];
    assert.deepEqual(
      comparisons(copy, Infinity)[0].rows.map((r) => r.field),
      ["assists"],
    );
  }
  const copy = structuredClone(example);
  copy[0].versions.reverse();
  assert.throws(() => comparisons(copy, Infinity));
});
