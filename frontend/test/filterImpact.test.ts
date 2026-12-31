import test from "node:test";
import assert from "node:assert/strict";
import { filterImpact } from "../lib/filterImpact.ts";
const rule = { field: 0, op: "Equals" as const, value:"secret" };
const config = { rules:[rule,rule,rule], mode:"All" as const, fold:false, trim:false, invert:false, marker:"" };
const rows = ["None","1","1 3","1 2 3"].map((matched,i) => ({
  source:i+1, matched, decision:i >= 3 ? "Keep" : "Reject", reason:i===2?"Manual":"Filter",
}));
test("middle thresholds preserve manual decisions without changing the original rows",()=>{
  const report = filterImpact(rows, config, 0, 2, true);
  assert.deepEqual(report.bins,[1,1,1,1]);
  assert.equal(report.protectedCount,1);
  assert.equal(report.added,0);
  assert.equal(filterImpact(rows,config,0,2,false).added,1);
  assert.equal(rows[2].decision,"Reject");
  assert.ok(!JSON.stringify(report.audit).includes("secret"));
});
test("omission caps the threshold and inversion acts after counting",()=>{
  const result=filterImpact(rows,{...config,invert:true},2,3,false);
  assert.equal(result.minimum,2);
  assert.deepEqual(result.bins,[1,1,2]);
  assert.deepEqual([result.added,result.removed],[2,1]);
});
