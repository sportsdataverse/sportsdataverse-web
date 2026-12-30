import test from "node:test";
import assert from "node:assert/strict";
import { benchmarkDownload, benchmarks, metrics, samples, seasons } from "../lib/teamBenchmarks.ts";
import { sqlTeams } from "../lib/sqlTeams.ts";
import { publicCharts } from "../lib/publicCharts.ts";

test("each reviewed ranking preserves game minimums, metric direction and focus history", () => {
  for (const season of seasons) for (const min of samples) for (const [metric] of metrics) {
    for (const { code } of sqlTeams) {
      const report = benchmarks({ season, min, metric, team: code })!;
      const { history, rows, selected, median, link } = report;
      assert.equal(history.length, 3);
      assert.equal(rows.length, season === "2026" && min !== "1" ? 14 : 30);
      assert.ok(rows.every(r => r.games >= Number(min) && Number.isFinite(r.value)));
      assert.equal(selected !== undefined, history.find(h => h.year === Number(season))!.games >= Number(min));
      assert.ok(rows.every((r,i) => !i || (metric === "avgTurnovers" ?
        rows[i-1].value <= r.value : rows[i-1].value >= r.value)));
      assert.equal(median, (rows[rows.length/2].value + rows[rows.length/2 - 1].value) / 2);
      assert.equal(new URL(link(), "https://example.org").searchParams.get("team"), code);
    }
  }
});

test("unfiltered rebound leaders reproduce each chart and ties skip places", () => {
  for (const chart of publicCharts) {
    const result = benchmarks({ season: String(chart.season), metric: "totalRebounds", min: "1" })!;
    assert.deepEqual(result.rows.slice(0, 5).map(r => [r.code, r.value]), chart.rows);
    if (chart.season === 2024) assert.deepEqual(result.rows.slice(0,5).map(r => r.rank), [1,2,3,3,5]);
    const csv = benchmarkDownload(new URL(result.link(), "https://example.org").searchParams)!;
    assert.equal(csv.data.split("\r\n").length, 31);
    assert.ok(csv.data.includes(chart.source.digest));
  }
});

test("benchmarks reject partial numbers, duplicates and unknown fields", () => {
  for (const query of ["season=2027", "min=82x", "team=BOS&team=MIA", "metric=__proto__", "team=NYK"]) {
    assert.equal(benchmarkDownload(new URLSearchParams(query)), null);
  }
  assert.equal(benchmarks({team:["BOS"]}), null);
});
