import test from "node:test";
import assert from "node:assert/strict";
import { qualityReports, qualityStatus, reportLink } from "../lib/publicQuality.ts";

test("missing, late, corrected and invalid releases carry the relevant timestamp", () => {
  const checked = "2026-04-04T03:00:00Z", updated = "2026-04-01T03:00:00Z";
  const due = "2026-04-02T03:00:00Z", corrected = "2026-04-03T03:00:00Z";
  const input = { checked, updated, valid: true };
  assert.deepEqual(qualityStatus(input), { label: "Verified", at: updated });
  assert.deepEqual(qualityStatus({ checked, valid: false }), { label: "Missing", at: checked });
  assert.deepEqual(qualityStatus({ ...input, due }), { label: "Late", at: due });
  assert.deepEqual(qualityStatus({ ...input, due, corrected }), { label: "Corrected", at: corrected });
  assert.deepEqual(qualityStatus({ ...input, valid: false }), { label: "Check failed", at: checked });
  assert.equal(qualityStatus({ ...input, corrected: "bad" }).label, "Check failed");
});

test("issue reports contain only the affected release and public version details", () => {
  assert.equal(reportLink("private", 2025), null);
  for (const { dataset, rows } of qualityReports) {
    assert.ok(rows.every(row => row.Check === "Verified"));
    for (const release of dataset.releases) {
      const url = new URL(reportLink(dataset.tag, release.year)!);
      const body = url.searchParams.get("body")!;
      assert.ok(body.includes(release.url) && body.includes(release.sha256));
      assert.doesNotMatch(body, /account|token|owner|auth|log|run_id/i);
    }
  }
});
