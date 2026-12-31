import test from "node:test";
import assert from "node:assert/strict";
import { examples, validateRows, repairImpact, repairQueue, repairCsv } from "../lib/csvRules.ts";
import { parseCsv } from "../lib/csvProfile.ts";

const report = validateRows(parseCsv(examples), {marker:"",version:1,rules:[
  {field:"id",check:"Unique",value:""},{field:"date",check:"Date",value:""},
]});
test("plan coverage counts overlapping failures once per row",()=>{
  const result = repairImpact(report,[1]);
  assert.deepEqual(result.counts,{All:2,Single:1,Multiple:1,Covered:1,Partial:1,Untouched:0});
  assert.equal(result.total,3);
  assert.deepEqual(result.rows.map(r=>r.left),[[2],[]]);
  assert.equal(repairImpact(report,[1,2]).counts.Covered,2);
  assert.equal(repairImpact(report,[]).counts.Untouched,2);
  assert.equal(report.passed,3);
});
test("rule and plan filters intersect and export omits field names and cells",()=>{
  const {rows} = repairImpact(report,[1]);
  const partial = repairQueue(rows,"Partial",2,false);
  assert.deepEqual(partial.map(r=>r.row),[2]);
  assert.equal(repairQueue(rows,"Single",2,false).length,0);
  assert.equal(repairQueue(rows,"Multiple",1,false).length,1);
  const csv = repairCsv(partial);
  assert.match(csv,/"R1 R2","R1","R2"/);
  assert.doesNotMatch(csv,/2025|002|date/);
});
test("priority order breaks ties by source row, keeping original order intact",()=>{
  const {rows} = repairImpact({passed:0,counts:[3,2],issues:[
    {row:1,ids:[1]},{row:2,ids:[1,2]},{row:3,ids:[1,2]},
  ]},[]);
  assert.deepEqual(repairQueue(rows,"All",0,true).map(r=>r.row),[2,3,1]);
  assert.deepEqual(rows.map(r=>r.row),[1,2,3]);
});
