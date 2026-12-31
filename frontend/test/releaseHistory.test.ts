import assert from "node:assert/strict";
import test from "node:test";
import { checkAge, editions, editionId, historyFor, sourceReceipt, type Edition } from "../lib/releaseHistory.ts";
import { releases } from "../lib/publicQuality.ts";
import { releasePlan } from "../lib/releasePlan.ts";

test("each approved edition binds the observed hash, publication and ingestion to separate checks", () => {
  assert.ok(editions.length);
  assert.equal(new Set(editions.map(editionId)).size, editions.length);
  for (const file of releases) {
    const snapshots = editions.filter(e => e.slug === file.slug && e.year === file.year);
    assert.equal(snapshots.length, 2);
    const [first, last] = snapshots;
    assert.equal(checkAge(last, Date.parse(last.checked) + 86400000), "1 day ago");
    assert.equal(last.sha256, file.sha256);
    assert.ok(first.published! < first.ingested! && first.ingested! < first.checked && first.checked < last.checked);
    assert.equal(historyFor(snapshots, last).observations.at(-1)?.label, "Unchanged");
    assert.equal(JSON.parse(sourceReceipt(last)).url, undefined);
    const link = new URL(releasePlan(releases, [file.slug + "." + file.year], editionId(last)).link);
    assert.equal(link.searchParams.get("edition"), editionId(last));
    assert.ok(link.searchParams.has("files"));
  }
});

test("missing links fall back only to matching bytes, never a withdrawn or overwritten URL", () => {
  const [previous, current] = editions;
  const failed: Edition = { ...current, status: "unavailable", url: "https://example.org/new" };
  assert.equal(historyFor([failed, previous], failed).source, previous);
  const revised: Edition = { ...current, sha256: "a".repeat(64) };
  const comparison = historyFor([revised, previous], previous);
  assert.equal(comparison.source, null);
  assert.deepEqual(comparison.observations.map(r => r.label), ["Season first recorded", "File revised"]);
  const withdrawn: Edition = { ...current, status: "withdrawn" };
  assert.equal(historyFor([withdrawn, previous], previous).source, null);
  assert.equal(historyFor([withdrawn, previous], previous).withdrawn, true);
});
