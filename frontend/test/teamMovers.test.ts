import test from "node:test";
import assert from "node:assert/strict";
import { metrics, samples } from "../lib/teamBenchmarks.ts";
import { movers, moversDownload, comparisons } from "../lib/teamMovers.ts";

test("published pairs retain positive baselines and exact competition ranks in every ordering", () => {
  for (const season of ["2025","2026"]) for (const [metric] of metrics) for (const min of samples) {
    for (const [by] of comparisons) for (const order of ["high","low"]) {
      const { rows, median, link, current, prior } = movers({ season, metric, min, by, order })!;
      assert.equal(rows.length, season === "2026" && min !== "1" ? 14 : 30);
      assert.equal(median, (rows[rows.length / 2 - 1][by] + rows[rows.length / 2][by]) / 2);
      for (const r of rows) {
        assert.equal(r.start.code, r.end.code);
        assert.ok(r.start.value > 0 && Number.isFinite(r.relative));
        assert.ok(Math.min(r.start.games,r.end.games) >= Number(min));
        assert.equal(r.rank, 1 + rows.filter(t => order === "high" ? t[by] > r[by] : t[by] < r[by]).length);
      }
      const download = moversDownload(new URL(link(), "https://example.org").searchParams)!;
      assert.equal(download.data.split("\r\n").length, rows.length + 1);
      assert.ok(download.data.includes(current.source.digest) && download.data.includes(prior.source.digest));
    }
  }
});

test("paired rank excludes missing teams and treats fewer turnovers as a higher place", () => {
  const report = movers({ season:"2026", metric:"avgTurnovers", by:"places" })!;
  assert.equal(report.selected, undefined);
  const miami = report.rows.find(r => r.code === "MIA")!;
  assert.deepEqual([miami.start.rank, miami.from, miami.to, miami.places], [6,2,1,1]);
  assert.equal(movers({ season:"2026", min:"1" })!.selected!.end.games, 7);
});

test("rate changes use original units and a separate baseline-relative percent", () => {
  const r = movers({metric:"fieldGoalPct"})!.selected!;
  assert.equal(r.delta.toFixed(2), "-2.45");
  assert.equal(r.relative.toFixed(2), "-5.04");
});

test("invalid and repeated comparisons have no export", () => {
  for (const q of ["season=2024", "season=2025&season=2026", "by=__proto__", "order=asc", "team=bad",
    "min=41.5", "metric=unknown", "by=relative&by=places"]) {
    assert.equal(moversDownload(new URLSearchParams(q)), null);
  }
  assert.equal(movers({ by:["places"] }), null);
});
