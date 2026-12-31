import test from "node:test";
import assert from "node:assert/strict";
import { commonOpponents, marginSensitivity, opponentsCsv } from "../lib/commonOpponents.ts";
import { tally } from "../lib/standings.ts";

test("each omission matches a fresh calculation on remaining opponents",()=>{
  for (const sample of ["All","Home","Away","Within 5"]) {
    const base = commonOpponents({sample})!;
    const checks = marginSensitivity(base);
    assert.equal(checks.length,base.rows.length);
    for (const [i,c] of checks.entries()) {
      const keep = base.rows.filter(r=>r.code!==c.opponent);
      const a = tally(keep.flatMap(r=>r.a)), b = tally(keep.flatMap(r=>r.b));
      assert.equal(c.first_games,a.count);
      assert.equal(c.second_games,b.count);
      assert.equal(c.pooled_gap,a.margin!-b.margin!);
      assert.ok(Math.abs(c.equal_gap-keep.reduce((s,r)=>s+r.gap,0)/keep.length)<1e-10);
      if(i) assert.ok(Math.abs(c.equal_change)<=Math.abs(checks[i-1].equal_change));
    }
  }
});
test("swap reverses changes and keeps the same leading club",()=>{
  const left = marginSensitivity(commonOpponents({})!);
  const right = marginSensitivity(commonOpponents({team:"NY",other:"BOS"})!);
  for (const c of left) {
    const other = right.find(r=>r.opponent===c.opponent)!;
    assert.equal(c.pooled_edge,other.pooled_edge);
    assert.equal(c.equal_change+other.equal_change,0);
  }
});
test("a single opponent cannot be removed and exported reports preserve links",()=>{
  const report = commonOpponents({})!;
  assert.deepEqual(marginSensitivity({...report,rows:report.rows.slice(0,1)}),[]);
  const csv = opponentsCsv(new URLSearchParams("detail=sensitivity"))!;
  assert.equal(csv.trim().split(/\r?\n/).length,29);
  assert.ok(csv.includes("#sensitivity") && csv.includes(report.source.sha256));
});
