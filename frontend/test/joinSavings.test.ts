import test from "node:test";
import assert from "node:assert/strict";
import { joinSavings } from "../lib/joinSavings.ts";
const group = (left:number,right:number) => ({ left,right, values:["private"], matches:left*right,
  leftRow:left?1:null, rightRow:right?1:null, relation:"Many to many" as const });
const plan = { groups:[group(2,0),group(2,3),group(0,4)], output:{Inner:6,Left:9,Right:11,Full:14} };
test("only covered sides of an outer join count toward savings",()=>{
  const result = joinSavings(plan,"Full","Both",6,"One to one");
  assert.deepEqual([result.remaining,result.saved,result.left,result.right,result.needed],[5,9,2,5,2]);
  assert.equal(result.blocked,0);
  assert.deepEqual(result.audit.map(g=>g.saved),[5,3,1]);
  assert.ok(!JSON.stringify(result.audit).includes("private"));
  assert.equal(joinSavings(plan,"Inner","Right",1,"One to one").needed,null);
  assert.equal(joinSavings(plan,"Left","Right",20,"One to one").blocked,2);
  assert.equal(joinSavings(plan,"Right","Left",20,"Many to one").needed,0);
});
test("large groups use frequencies without allocating join pairs",()=>{
  const result = joinSavings({...plan,groups:[group(20000,20000)],output:{...plan.output,Inner:400000000}},"Inner","Both",1,"Many to one");
  assert.equal(result.saved,399999999);
  assert.equal(result.needed,1);
});
