import test from "node:test";
import assert from "node:assert/strict";
import { assumptions, compareExtraction } from "../lib/extraction.ts";

const plan = { label: "Test", maxRows: 10000, bulkExport: true };
test("first change includes a partial page and metadata with identical projections", () => {
  const r = compareExtraction(plan, assumptions, ["team", "game"]);
  assert.deepEqual(r.change, { row: 1001, label: "Paged export" });
  const api = r.estimates[0];
  assert.equal(api.raw, 600000 + 19 * 200);
  assert.equal(api.wire, 241520);
  assert.equal(api.roundTrip, 1600);
  assert.equal(api.streamed, 65536);
  assert.equal(r.estimates[2].raw, 25000 * 108);
});

test("free excludes exports and archive still pays for unused fields", () => {
  const r = compareExtraction({ ...plan, bulkExport: false }, assumptions, ["score"]);
  assert.equal(r.estimates.length, 2);
  assert.equal(r.final.label, "Open archive");
  assert.equal(r.estimates[0].raw, 123800);
});

test("missing and inconsistent assumptions prevent comparisons", () => {
  assert.throws(() => compareExtraction(plan, { ...assumptions, bandwidth: NaN }, []), /Transfer rate.*projected/);
  assert.throws(() => compareExtraction(plan, { ...assumptions, low: 40000 }, ["score"]), /minimum/);
});
