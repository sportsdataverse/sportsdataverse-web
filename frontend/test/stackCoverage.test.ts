import test from "node:test";
import assert from "node:assert/strict";
import { stackCoverage, belowCoverage } from "../lib/stackCoverage.ts";
const fields = [{left:0,right:-1},{left:1,right:0}];
const records = [{file:"left",row:1,output:1},{file:"right",row:1,output:2},{file:"left",row:2,output:null}] as const;
test("schema padding differs from blanks and omitted values",()=>{
  const coverage=stackCoverage(fields,[...records],(r,f)=> f[r.file]<0 ? null : f.left===0 || r.file==="left" ? "0":" ");
  assert.deepEqual(coverage.map(r=>[r.filled,r.absent,r.blank,r.filled_omitted]),[[1,1,0,1],[1,0,1,1]]);
  assert.equal(coverage[0].right_column,null);
  assert.equal(belowCoverage(coverage,50).length,0);
});
test("rank retained coverage independently of order and omit tracking columns",()=>{
  const rows=stackCoverage(fields,[...records],(r,f)=> f.left===0 && r.file==="right" ? null:"private");
  assert.deepEqual(belowCoverage(rows,95).map(r=>r.field),[1]);
  assert.ok(!JSON.stringify(rows).includes("private"));
  assert.equal(rows[1].from_right,1);
});
