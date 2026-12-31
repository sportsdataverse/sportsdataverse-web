import assert from "node:assert/strict";
import { test } from "node:test";
import { traceRelease } from "../lib/releaseLineage.ts";
import { editions } from "../lib/releaseHistory.ts";

test("both observations for each public release match rebuilt snapshots", () => {
  assert.equal(editions.length, 18);
  for (const edition of editions) {
    const trace = traceRelease(edition)!;
    assert.equal(trace.sha256, edition.sha256);
    assert.ok(trace.sourceMatches);
    assert.ok(trace.artifacts.every(a => a.count && !a.reason));
  }
  const college = traceRelease(editions.find(e => e.slug === "mbb-rosters")!)!;
  assert.deepEqual([college.sourceRows, ...college.artifacts.map(r => r.count)], [15223, 4, 1, 15216, 15221]);
});

test("changed bytes and replacement editions cannot inherit verified projections", () => {
  const first = editions[0];
  const changed = { ...editions[1], sha256: "a".repeat(64) };
  const trace = traceRelease(first, [first, changed])!;
  assert.equal(trace.source, null);
  assert.equal(trace.sourceRows, null);
  assert.ok(trace.artifacts.every(a => a.reason && a.count === null));
  assert.equal(traceRelease(first, [first, { ...changed, status: "withdrawn" }]), null);
  assert.equal(traceRelease(changed), null);
  assert.equal(traceRelease(first, editions, new Map())!.artifacts[0].count, null);
});
