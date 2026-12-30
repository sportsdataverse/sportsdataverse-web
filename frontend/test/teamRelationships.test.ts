import test from "node:test";
import assert from "node:assert/strict";
import { metrics, samples, seasons } from "../lib/teamBenchmarks.ts";
import { correlation, rankCorrelation, relationships, relationshipsDownload } from "../lib/teamRelationships.ts";

test("correlations handle constants, unequal samples, negative slopes and tied midranks", () => {
  assert.equal(correlation([1,2,3],[5,3,1]),-1);
  assert.equal(correlation([1,2,3],[2,3,2]),0);
  assert.equal(correlation([1,2],[1]),null);
  assert.equal(correlation([0.1,0.1,0.1],[1,2,3]),null);
  assert.equal(rankCorrelation([1,2,3],[4,4,4]),null);
  assert.equal(rankCorrelation([1,2,2,4],[10,30,20,40])!.toFixed(6),"0.948683");
});

test("all archived axis pairs preserve the same eligible sample, axis symmetry and valid exports", () => {
  for (const season of seasons) for (const min of samples) for (const [x] of metrics) for (const [y] of metrics) {
    if (x === y) continue;
    const report = relationships({season,min,x,y})!;
    const { rows, summary, link, strongest } = report;
    const reversed = relationships({season,min,x:y,y:x})!;
    assert.equal(rows.length,season === "2026" && min !== "1" ? 14 : 30);
    assert.equal(new Set(rows.map(p => p.code)).size,rows.length);
    assert.ok(rows.every(p => p.games >= Number(min) && p.without !== null && p.influence !== null));
    assert.equal(summary.pearson,reversed.summary.pearson);
    assert.equal(summary.spearman,reversed.summary.spearman);
    assert.ok(summary.pearson !== null && Math.abs(summary.pearson) <= 1);
    assert.ok(summary.spearman !== null && Math.abs(summary.spearman) <= 1);
    assert.equal(strongest.influence,Math.max(...rows.map(p => p.influence!)));
    const download = relationshipsDownload(new URL(link(),"https://example.org").searchParams)!;
    assert.equal(download.data.split("\r\n").length,rows.length + 1);
    assert.ok(download.data.includes(summary.sha256));
  }
});

test("excluded focus leaves full sample intact and leave-one-out omits the specified team", () => {
  const excluded = relationships({season:"2026"})!;
  assert.equal(excluded.selected,undefined);
  assert.equal(excluded.summary.without_focus,null);
  const miami = relationships({season:"2026",team:"MIA"})!;
  assert.equal(miami.summary.pearson,excluded.summary.pearson);
  assert.equal(miami.summary.pearson!.toFixed(5),"0.58554");
  assert.equal(miami.summary.spearman!.toFixed(5),"0.65275");
  assert.equal(miami.strongest.code,"MIA");
  assert.equal(miami.summary.without_focus!.toFixed(5),"0.50010");
});

test("reject repeated settings, identical axes and unsupported metrics", () => {
  assert.equal(relationships({x:["avgPoints"]}),null);
  for (const q of ["x=avgPoints","x=bad","y=__proto__","team=MIA&team=GS","x=avgAssists&x=avgAssists",
    "season=2027","min=0","team=N/A"]) {
    assert.equal(relationshipsDownload(new URLSearchParams(q)),null);
  }
});
