import test from "node:test";
import assert from "node:assert/strict";
import {
  joinPrivate,
  normalizeUpload,
  checkUpload,
} from "../lib/privateJoin.ts";
test("aliases, overlapping IDs and unmatched rows reconcile", () => {
  const input = [
    { id: 1, old: "a" },
    { id: 2, old: "x" },
    { id: 3, old: "x" },
  ];
  const uploaded = ["a", 2, "x", "01", null].map((key) => ({
    key,
    projection: 5,
  }));
  const { matches, rejected } = joinPrivate(
    input,
    uploaded,
    "id",
    "key",
    "old",
  );
  assert.deepEqual(
    matches.map((r) => r.id),
    [1, 2],
  );
  assert.equal(matches[0]["private.projection"], 5);
  assert.deepEqual(
    rejected.map((r) => r.reason),
    ["Ambiguous", "Unmatched", "Missing key"],
  );
  assert.equal(matches.length + rejected.length, uploaded.length);
  assert.equal(joinPrivate([], uploaded, "id", "key", "").matches.length, 0);
});
test("limits are applied before and after decoding", () => {
  assert.equal(checkUpload({ name: "x.PARQUET", size: 240 }), "parquet");
  assert.throws(() => checkUpload({ name: "x.csv", size: 3000000 }));
  assert.throws(() => normalizeUpload(Array(2001).fill({})));
  assert.throws(() => normalizeUpload([{ nested: {} }]));
  assert.equal(
    normalizeUpload([{ id: 1000000000000000000n }])[0].id,
    "1000000000000000000",
  );
});
