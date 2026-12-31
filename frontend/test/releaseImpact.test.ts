import assert from "node:assert/strict";
import { test } from "node:test";
import { editions } from "../lib/releaseHistory.ts";
import { traceRelease } from "../lib/releaseLineage.ts";
import { releaseImpact } from "../lib/releaseImpact.ts";

test("lineage links follow the edition and export a fixed public scope", () => {
  for (const e of editions) {
    const report = releaseImpact(traceRelease(e)!);
    assert.equal(report.verified, e.slug === "nba-schedule" ? 4 : 3);
    assert.equal(report.unverified, 0);
    assert.equal(new URL(report.provenance).searchParams.get("edition"), report.edition);
    for (const view of report.views) {
      const url = new URL(view.url!);
      assert.equal(url.origin, "https://www.sportsdataverse.org");
      if (url.pathname === "/data/rosters") {
        assert.equal(url.searchParams.get("league"), e.slug === "mbb-rosters" ? "MBB" : "NBA");
      } else assert.equal(url.searchParams.get("season"), String(e.year));
    }
  }
});

test("a missing roster supplement isolates the affected view and preserves unrelated links", () => {
  const trace = traceRelease(editions.find(e => e.slug === "nba-rosters")!)!;
  const report = releaseImpact({ ...trace, artifacts: trace.artifacts.filter(a => a.name !== "rosterListings") });
  assert.deepEqual([report.verified, report.unverified], [2, 1]);
  assert.deepEqual(report.views.find(v => !v.url)?.missing, ["rosterListings"]);
  assert.equal(releaseImpact({ ...trace, sourceMatches: false }).verified, 0);
});
