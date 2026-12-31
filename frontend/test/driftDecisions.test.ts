import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv } from "../lib/csvProfile.ts";
import { driftExample, fingerprint, compareFields } from "../lib/csvDrift.ts";
import { maskedRows, protectedReport, readDecisions, resolution, snapshotHash, validDecision } from "../lib/driftDecisions.ts";

const [left, right] = driftExample.map(parseCsv);
const fields = compareFields(fingerprint(left, ""), fingerprint(right, ""), false, 0)!.filter(f => f.changes.length);
const decision = { field: "id", at: "2027-01-01T00:00:00.000Z", category: "Expected" as const, reason: "New key" };

test("Field decisions resolve once, require dismissal reasons and can reopen", () => {
  assert.equal(validDecision({ ...decision, reason: " " }), false);
  const state = resolution(fields, [decision, decision], [{ ...decision, category: "Suspicious" }]);
  assert.equal(state.reviewed, 1);
  assert.equal(state.open, 5);
  assert.deepEqual(state.conflicts, ["id"]);
  assert.equal(resolution(fields, [decision, { ...decision, category: "Unresolved" }], []).open, 6);
});

test("Scope binds exact bytes, ordering and settings, rejecting stale or malformed reviews", async () => {
  const [previous, incoming] = await Promise.all(driftExample.map(t => snapshotHash(new Blob([t]))));
  const scope = { previous, incoming, marker: "", fold: false, limit: 0 };
  const raw = JSON.stringify({ version: 1, scope, history: [decision] });
  assert.deepEqual(readDecisions(raw, scope, fields), [decision]);
  const changed = await snapshotHash(new Blob([driftExample[1] + "\n"]));
  for (const bad of [{ incoming: changed }, { incoming: previous, previous: incoming }, { fold: true }])
    assert.match(String(readDecisions(raw, { ...scope, ...bad }, fields)), /changed/);
  assert.equal(typeof readDecisions(raw.replace("New key", ""), scope, fields), "string");
  assert.equal(typeof readDecisions(raw.replace("Expected", "Invalid"), scope, fields), "string");
});

test("Samples expose types, summary exports only names and row counts", () => {
  assert.deepEqual(maskedRows(right, 1, "", "2, 3,2"), [{ sample: 1, kind: "Text" }, { sample: 2, kind: "Text" }]);
  assert.equal(maskedRows(right, 1, "", "4"), null);
  assert.deepEqual(protectedReport(fields)[0], { previous: "id", incoming: "id", previousRows: 3, incomingRows: 3 });
  assert.doesNotMatch(JSON.stringify(protectedReport(fields)), /001|Bay|New key/);
});
