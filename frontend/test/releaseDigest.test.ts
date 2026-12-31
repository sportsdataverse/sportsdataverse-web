import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseDigest, testReceipt } from "../lib/releaseDigest.ts";

const a = "2026-04-20T00:00:00Z";
const b = "2026-04-21T00:00:00Z";
const file = {
  file: "a", studies: [], quietHours: 24, previous: "v1", current: "v2",
  checks: [
    { kind: "Coverage", match: true, reason: "Field change" },
    { kind: "Revision", match: true, reason: "Revision change" },
    { kind: "Other", match: false, reason: "Below threshold" },
  ],
};

test("one item per file includes every matched change and prioritizes affected studies", () => {
  const digest = releaseDigest(a, b, [file, { ...file, file: "b", studies: ["Study"] }], []);
  assert.deepEqual(digest.items.map(item => item.file), ["b", "a"]);
  assert.equal(digest.items[0].included.length, 2);
  assert.equal(digest.files[1].checks[2].reason, "Below threshold");
  assert.equal(testReceipt(digest, false, true, []), null);
  assert.equal(testReceipt(digest, true, false, []), null);
  const receipt = testReceipt(digest, true, true, [])!;
  assert.equal(receipt.keys.length, 4);
  assert.equal(testReceipt(digest, true, true, [receipt]), null);
  const duplicate = releaseDigest(a, b, [{ ...file, file: "c" }], [receipt]);
  assert.equal(duplicate.items.length, 0);
  assert.match(duplicate.empty, /already/);
});

test("quiet time runs from the last test receipt per file and type and expires at the exact boundary", () => {
  const receipt = testReceipt(releaseDigest(a, b, [file], []), true, true, [])!;
  const quiet = releaseDigest(b, "2026-04-21T23:59:59Z", [file], [receipt]);
  assert.match(quiet.files[0].checks[0].reason, /24-hour/);
  assert.equal(quiet.items.length, 0);
  assert.equal(testReceipt(quiet, true, true, []), null);
  assert.equal(releaseDigest(b, "2026-04-22T00:00:00Z", [file], [receipt]).items.length, 1);
  assert.equal(releaseDigest(b, "2026-04-21T01:00:00Z", [{ ...file, file: "c" }], [receipt]).items.length, 1);
});
