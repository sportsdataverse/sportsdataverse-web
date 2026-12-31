import assert from "node:assert/strict";
import test from "node:test";
import { releaseCloseout } from "./release-closeout.mjs";

const head = "a".repeat(40), base = "b".repeat(40), merge = "c".repeat(40);
const receipt = { pr: 1, head, base, checks: [
  { id: 1, head, name: "lib", status: "completed", conclusion: "success" },
  { id: 2, head, name: "evidence", status: "queued", conclusion: null },
] };
const production = { state: "success", sha: merge };
const lastVerified = { sha: merge, at: "2026-12-31T12:00:00Z" };
const batch = { receipt, merge, production, lastVerified };

test("refresh touches only pending check IDs, verifies identity and preserves the decision record", () => {
  const requests = [];
  const run = { id: 2, name: "evidence", head_sha: head, status: "completed", conclusion: "failure" };
  const result = releaseCloseout(batch, { lookup: id => { requests.push(id); return run; } });
  assert.deepEqual(requests, [2]);
  assert.deepEqual(result.pending, []);
  assert.equal(result.checks[1].conclusion, "failure");
  assert.equal(result.receipt.checks[1].status, "queued");
  for (const patch of [{ id: 3 }, { head_sha: merge }, { name: "lib" }]) {
    assert.throws(() => releaseCloseout(batch, { lookup: () => ({ ...run, ...patch }) }), /match/);
  }
});

test("only a successful squash deployment matches, a newer verified descendant retains the earlier read", () => {
  const now = Date.parse("2026-12-31T12:01:14Z");
  assert.equal(releaseCloseout(batch).deployment, "matched");
  const other = { ...batch, production: { state: "success", sha: base } };
  assert.equal(releaseCloseout(other).deployment, "unconfirmed");
  const result = releaseCloseout({ ...batch, production: { ...other.production, supersedes: merge } }, { now });
  assert.equal(result.deployment, "superseded");
  assert.equal(result.ageSeconds, 74);
  assert.equal(result.lastVerified.sha, merge);
  assert.equal(releaseCloseout(batch, { now: 0 }).ageSeconds, null);
  assert.equal(releaseCloseout({ ...batch, lastVerified: { ...lastVerified, sha: base } }).lastVerified, null);
});

test("lab attempts stay on one release with route-specific warnings and absent medians", () => {
  const route = "/data/budget";
  const summary = { routes: [route, "/"], presets: ["mobile"], warnings: { [route]: ["DOM growth"], "/": [] },
    results: { [route]: { mobile: { head: { dom: { median: 478 } } } } } };
  const report = { head, base, id: 1, summary };
  const input = { ...batch, reports: [report, report, { ...report, id: 2, base: merge }], priorities: { [route]: "W1689" } };
  const result = releaseCloseout(input);
  assert.equal(result.release, merge);
  assert.deepEqual(result.attempts.map(a => a.baseline), ["matched", "changed"]);
  const [first, second] = result.attempts[0].pages;
  assert.equal(first.followUp, "W1689");
  assert.deepEqual(first.devices[0].dom, { before: null, after: 478 });
  assert.equal(second.followUp, null);
  assert.deepEqual(second.warnings, []);
  assert.throws(() => releaseCloseout({ ...input, reports: [{ ...report, head: base }] }), /revision/);
});
