import assert from "node:assert/strict";
import test from "node:test";
import { frontier, frontierCsv, layers } from "../lib/benchmarkFrontier.ts";
import { benchmarks, metrics, samples, seasons } from "../lib/teamBenchmarks.ts";

test("identical peers share a tier, one equal coordinate can still block", () => {
  const points = [[4,1], [3,3], [3,3], [3,1], [0,0]].map(([x,y],i) => ({x,y,code:String(i)}));
  const rows = layers(points);
  assert.deepEqual(rows.map(r=>r.depth),[1,1,1,2,3]);
  assert.deepEqual(rows[3].blockers,["0","1","2"]);
  assert.deepEqual(rows[1].leads,["3","4"]);
});

test("the two endpoints exactly recover the original competition ranks", () => {
  for (const season of seasons) for (const min of samples) for (const [metric] of metrics) {
    const { first, second, rows } = frontier({ season, min, metric })!;
    for (const r of rows) {
      assert.equal(r.ranks[100],first.rows.find(t=>t.code===r.code)!.rank);
      assert.equal(r.ranks[0],second.rows.find(t=>t.code===r.code)!.rank);
      assert.equal(r.ranks.length,101);
    }
  }
});

test("swapping axes preserves both ranking and frontier when the weights are complementary", () => {
  const a = frontier({ share:"80" })!;
  const b = frontier({ metric:"avgTurnovers", partner:"avgPoints", share:"20" })!;
  const summary = (t:typeof a) => t.rows.map(r=>[r.code,r.rank,r.depth,r.best,r.worst,r.topFive]);
  assert.deepEqual(summary(a),summary(b));
  assert.deepEqual(a.rows.filter(r=>r.depth===1).map(r=>r.code),["CLE","OKC"]);
  assert.equal(a.selected!.rank,5);
  assert.equal(a.selected!.topFive,82);
  assert.deepEqual(a.selected!.blockers,["OKC"]);
});

test("invalid percentages, repeated options and identical measures fail closed", () => {
  for (const q of ["share=101","share=0.1","share=03","partner=avgPoints","min=1&min=1","metric=x","partner=toString"]) {
    const params = new URLSearchParams(q);
    assert.equal(frontierCsv(params),null);
  }
  assert.equal(frontier({share:["10","10"]}),null);
  assert.equal(frontier({partner:["avgPoints","avgTurnovers"]}),null);
});

test("CSV includes every scenario and each source field for an eligible selection", () => {
  const report = frontier({})!;
  const teams = frontierCsv(new URLSearchParams())!.split("\r\n");
  assert.equal(teams.length,31);
  assert.ok(teams[1].includes(benchmarks({})!.source.digest));
  const scenarios = frontierCsv(new URLSearchParams("detail=weights"))!.split("\r\n");
  assert.equal(scenarios.length,102);
  assert.ok(scenarios[81].includes(report.link({share:"80"})));
});

test("ineligible focus teams never get a scenario export", () => {
  const report = frontier({season:"2026"})!;
  assert.equal(report.selected,undefined);
  assert.equal(frontierCsv(new URLSearchParams("season=2026&detail=weights")),null);
  assert.equal(frontierCsv(new URLSearchParams("season=2026"))!.split("\r\n").length,15);
});
