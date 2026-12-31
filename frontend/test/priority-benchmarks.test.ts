import assert from "node:assert/strict";
import test from "node:test";
import { benchmarkDownload, benchmarks, benchmarkStability } from "../lib/teamBenchmarks.ts";

test("excluded samples retain the denominator and omit invented rank changes", () => {
  const rows = benchmarkStability(benchmarks({ season: "2026", team: "BOS" })!);
  assert.deepEqual(rows.map(r => r.teams), [14, 14, 30]);
  assert.deepEqual(rows.map(r => r.games_short), [75, 34, 0]);
  assert.ok(rows.every(r => r.places_gained === null));
  assert.equal(rows[0].fraction_beaten, null);
  assert.ok(rows[2].rank);
});

test("ties and fewer turnovers use the correct peer direction", () => {
  for (const metric of ["avgTurnovers", "totalRebounds"]) {
    const report = benchmarks({ season: "2024", metric })!;
    const top = benchmarks({ season: "2024", metric, team: report.rows[2].code })!;
    const r = benchmarkStability(top)[0];
    const lower = top.rows.filter(x => metric === "avgTurnovers" ? x.value > top.selected!.value : x.value < top.selected!.value);
    assert.equal(r.behind, lower.length);
    assert.equal(r.fraction_beaten, lower.length / 29);
    if (metric === "totalRebounds") assert.equal(r.tied, 1);
  }
  assert.equal(benchmarkDownload(new URLSearchParams("detail=stability&detail=bad")), null);
});
