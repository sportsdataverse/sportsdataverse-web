import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv } from "../lib/csvProfile.ts";
import { pivotChanges, pivot } from "../lib/csvPivot.ts";
const report = pivot(parseCsv("name,year,score\nA,a,0\nA,b,5\nB,b,4\nC,a,NA\nC,b,4\nD,a,-10\nD,b,-6"), {
 row:0, column:1, value:2, measure:"Mean", marker:"NA", unique:false, strict:false, zero:true, sorted:false, skip:true
});
test("observed zeroes, absent combinations and missing results stay distinct", () => {
  const r = pivotChanges(report.matrix!,0,1,"Mean");
  assert.deepEqual(r.map(x=>x.status),["Increase","Absent pair","No result","Increase"]);
  assert.equal(r[0].percent,null);
  assert.equal(r[1].baseline,null);
  assert.equal(r[3].percent,40);
  assert.equal(r[3].change,4);
});
test("reverse comparison swaps values and baseline denominator", () => {
  assert.equal(pivotChanges(report.matrix!,1,0,"Mean")[0].percent,-100);
  assert.equal(pivotChanges(report.matrix!,1,0,"Mean")[3].change,-4);
  assert.deepEqual(pivotChanges(report.matrix!,0,0,"Mean"),[]);
});
