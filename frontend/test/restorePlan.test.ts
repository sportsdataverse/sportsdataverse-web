import test from "node:test";
import assert from "node:assert/strict";
import { releases } from "../lib/publicQuality.ts";
import { license } from "../lib/publicData.ts";
import { releaseId, releasePlan, releaseManifest } from "../lib/releasePlan.ts";
import { comparePlan, inspectPlan, manifestLimit } from "../lib/restorePlan.ts";

const ids = releases.map(releaseId);
const plan = releaseManifest(releasePlan(releases, ids), license);
const read = (value: unknown) => inspectPlan(JSON.stringify(value), releases);

test("restore the complete plan in archive order, including distinct files with identical names", () => {
  const files = [...plan.files].reverse();
  assert.equal(files[0].file, files[1].file);
  assert.deepEqual(read({ ...plan, files }), { ok: true, ids, total: 24553 });
  assert.ok(JSON.stringify(plan, null, 2).length < manifestLimit);
});

test("imported URLs and display labels are never returned or used for restored downloads", () => {
  const copy = structuredClone(plan);
  copy.link = copy.files[0].url = copy.files[0].name = "https://example.invalid/";
  const result = read(copy);
  assert.ok(result.ok);
  assert.deepEqual(releaseManifest(releasePlan(releases, result.ids), license), plan);
});

test("unavailable or changed files block the entire selection", () => {
  const copy = structuredClone(plan);
  copy.files[0].season = 2030;
  copy.files[1].sha256 = "0".repeat(64);
  copy.files[2].file = "other.csv";
  copy.files[3].rows++;
  copy.totalRows++;
  assert.deepEqual(read(copy), {
    ok: false, unavailable: 1, changed: releases.slice(1, 4).map(r => r.name + " " + r.year),
  });
});

test("reject malformed, duplicate, oversized and inconsistent manifests", () => {
  for (const value of [null, {}, [], { ...plan, version: 2 }, { ...plan, files: [] },
    { ...plan, totalRows: 0 }, { ...plan, files: [null] },
    { ...plan, files: [plan.files[0], plan.files[0]], totalRows: plan.files[0].rows * 2 },
    { ...plan, files: [{ ...plan.files[0], sha256: null }], totalRows: plan.files[0].rows }]) {
    assert.throws(() => read(value));
  }
  assert.throws(() => inspectPlan("not JSON", releases));
  assert.throws(() => inspectPlan(" ".repeat(manifestLimit) + JSON.stringify(plan), releases));
});

test("merge adds only new files and replace reports exactly what would be lost", () => {
  assert.deepEqual(comparePlan(ids.slice(0, 2), ids.slice(1, 3)), {
    additions: [ids[2]], removed: [ids[0]], combined: ids.slice(0, 3),
  });
});
