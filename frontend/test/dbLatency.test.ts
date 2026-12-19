import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

// Projected Vercel JSONL from two production intervals on 2026-12-19.
// The first interval with --limit 1 returned checkout only and hasMore=true.
const read = (name: string) => readFileSync(new URL(`./fixtures/vercel-timing-${name}.jsonl`, import.meta.url), "utf8");
const script = fileURLToPath(new URL("../scripts/db-latency.mjs", import.meta.url));
const run = (input: string, ...args: string[]) =>
  spawnSync(process.execPath, [script, ...args], { input, encoding: "utf8" });

test("independent timing snapshots combine in time order without exposing log fields or sparse estimates", t => {
  const dir = mkdtempSync(join(tmpdir(), "sdv-timing-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const snapshots = ["recent", "timeout"].map(name => {
    const path = join(dir, name);
    const capture = run(read(name), "--snapshot", path);
    assert.equal(capture.status, 0, capture.stderr);
    const saved = readFileSync(path, "utf8");
    assert.doesNotMatch(saved, /message|requestId|deploymentId/);
    return saved;
  });
  const combined = run(snapshots.join(""));
  assert.equal(combined.status, 0, combined.stderr);
  assert.match(combined.stdout, /packages.directory \| 1 \| 20 \| — \| —/);
  assert.match(combined.stdout, /packages.count \| 1 \| 1 \| — \| — \| 1 \| 0 \| —/);
  assert.ok(combined.stdout.indexOf("09:08:10") < combined.stdout.indexOf("14:46:05"));
  const duplicate = run(snapshots[0] + snapshots[0]);
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /Overlapping/);
});

test("missing pages, missing summaries and incomplete log streams fail before reporting", () => {
  const [checkout, , summary] = read("timeout").trim().split("\n");
  const partial = JSON.parse(summary);
  partial.recordsReturned = 1;
  partial.pagination.hasMore = true;
  for (const input of [checkout, checkout + "\n" + summary, checkout + "\n" + JSON.stringify(partial)]) {
    const report = run(input);
    assert.equal(report.status, 1);
    assert.equal(report.stdout, "");
    assert.doesNotMatch(report.stderr, /pool.checkout/);
  }
});
