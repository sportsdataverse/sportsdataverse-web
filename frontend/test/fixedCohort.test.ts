import test from "node:test";
import assert from "node:assert/strict";
import snapshot from "../content/teamBenchmarks.json" with { type: "json" };
import { baseline, cohortDownload, fixedCohort } from "../lib/fixedCohort.ts";
import { metrics, samples } from "../lib/teamBenchmarks.ts";

test("common cohort keeps the same eligible codes, one cutoff and a fixed reference for all measures", () => {
  for (const [metric] of metrics) for (const min of samples) {
    const report = fixedCohort({ min, metric, reference: "2024" })!;
    const eligible = snapshot.filter(t => t.year === 2026 && t.gamesPlayed >= +min).map(t => t.code);
    const ref = snapshot.filter(t => t.year === 2024 && eligible.includes(t.code)).map(t => t[metric]);
    const mean = ref.reduce((s,v) => s + v, 0) / ref.length;
    const sd = Math.sqrt(ref.map(v => (v - mean) ** 2).reduce((a,b) => a+b) / ref.length);
    for (const s of report.series) {
      assert.deepEqual(new Set(s.rows.map(t => t.code)), new Set(eligible));
      for (const t of s.rows) {
        assert.ok(Math.abs(t.score! - (t.value - mean) / sd) < 1e-10);
        assert.equal(t.rank, 1 + s.rows.filter(r => metric === "avgTurnovers" ? r.value < t.value : r.value > t.value).length);
      }
    }
  }
});

test("eligibility changes by period, with explicit gaps and no manufactured baseline", () => {
  assert.deepEqual(fixedCohort({})!.excluded.find(t => t.code === "BOS")?.short, [{ year: 2026, games: 7 }]);
  assert.equal(fixedCohort({ period: "2024–2025" })!.excluded.length, 0);
  assert.equal(baseline([]), null);
  assert.equal(baseline([0.1, 0.1, 0.1])!.spread, 0);
  assert.equal(fixedCohort({ reference: "2026", period: "2024–2025" }), null);
  for (const query of ["metric=avgRebounds&metric=totalRebounds", "team=UNK", "reference=2020", "period=constructor", "min=0"]) {
    assert.equal(cohortDownload(new URLSearchParams(query)), null);
  }
});

test("cohort scores export every team and retain measure, eligibility, ranks and provenance", () => {
  const report = fixedCohort({ metric: "totalRebounds", min: "41", reference: "2026" })!;
  const data = cohortDownload(new URL(report.link(), "https://example.org").searchParams)!;
  const [header, ...lines] = data.split("\r\n");
  assert.equal(lines.length, 42);
  assert.match(header, /reference_population_sd/);
  for (const s of report.series) for (const t of s.rows) {
    const line = lines.find(row => row.startsWith('"' + s.year + '","' + t.code + '",'))!;
    assert.ok(line.includes('"41","2026"'));
    assert.ok(line.includes('"' + t.score + '","highest first","' + t.rank + '","14"'));
    assert.ok(line.includes(s.source.digest));
  }
});
