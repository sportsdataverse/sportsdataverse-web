import test from "node:test";
import assert from "node:assert/strict";
import { metrics, samples, seasons } from "../lib/teamBenchmarks.ts";
import { presets, teamWeights, weightsDownload } from "../lib/teamWeights.ts";

test("all preset populations reproduce per-team points, equal weights and omission ranks", () => {
  for (const season of seasons) for (const min of samples) for (const preset of presets) {
    const options = {season, min,...Object.fromEntries(Object.entries(preset.weights).map(([k,v]) => [k,String(v)]))};
    const {rows,population,link,equal} = teamWeights(options)!;
    assert.equal(rows.length,season === "2026" && min !== "1" ? 14 : 30);
    const equalRows = teamWeights(Object.fromEntries(new URL(link(equal),"https://example.org").searchParams))!.rows;
    for (const row of rows) {
      assert.equal(row.equalRank,equalRows.find(r => r.code === row.code)!.rank);
      assert.ok(Math.abs(row.score - row.parts.reduce((sum,p) => sum + p.points,0)) < 1e-10);
    }
    for (const [key] of metrics) {
      if (!preset.weights[key]) continue;
      const other = teamWeights({...options,[key]:"0"})!;
      for (const row of rows) {
        assert.equal(row.parts.find(p => p.metric === key)!.without,other.rows.find(r => r.code === row.code)!.rank);
      }
    }
    const download = weightsDownload(new URL(link(),"https://example.org").searchParams)!;
    assert.equal(download.data.split("\r\n").length,rows.length + 1);
    assert.ok(download.data.includes(population.source.digest));
  }
});

test("single-measure ties split occupied percentiles and tie in competition order", () => {
  const {rows} = teamWeights({season:"2024",totalRebounds:"1"})!;
  assert.deepEqual(rows.slice(0,5).map(r => r.rank),[1,2,3,3,5]);
  assert.equal(rows[2].score,100 * 26.5 / 29);
  assert.equal(rows[3].score,rows[2].score);
  assert.equal(rows[2].parts[0].without,null);
});

test("reversing all signs complements scores and common scaling preserves ranks", () => {
  const report = (scale:number) => teamWeights({avgPoints:String(scale),avgTurnovers:String(-2 * scale)})!;
  const direct = report(1), inverse = report(-1), doubled = report(2);
  for (const r of direct.rows) {
    assert.equal(r.rank,doubled.rows.find(t => t.code === r.code)!.rank);
    assert.ok(Math.abs(r.score + inverse.rows.find(t => t.code === r.code)!.score - 100) < 1e-10);
  }
  const miami = teamWeights({season:"2026",team:"MIA",avgPoints:"3",avgTurnovers:"-2"})!;
  assert.equal(miami.selected!.score,100);
  assert.equal(teamWeights({season:"2026"})!.selected,undefined);
});

test("malformed, repeated or all-zero choices have no CSV", () => {
  for (const q of ["avgPoints=0","avgAssists=0&avgPoints=0","avgTurnovers=1.5","fieldGoalPct=6","avgPoints=01",
    "avgRebounds=-0","avgPoints=2&avgPoints=3","min=10","season=2027","team=NYK"]) {
    assert.equal(weightsDownload(new URLSearchParams(q)),null);
  }
});
