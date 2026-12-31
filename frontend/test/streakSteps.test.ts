import test from "node:test";
import assert from "node:assert/strict";
import { streakSteps } from "../lib/streakSteps.ts";
const span=(id:string,scores:number[],breaker=false)=>({id,games:scores.map(margin=>({margin})),breaker});
test("runs through the last game count at earlier steps but never imply a loss",()=>{
  const [first,last]=streakSteps([span("a",[2,5,7]),span("b",[4,6],true),span("c",[9,2])],2);
  assert.deepEqual([first.reached,first.observed,first.unknown,first.rate],[3,2,1,0.5]);
  assert.deepEqual([first.close_observed,first.close_continued,first.other_observed],[1,1,1]);
  assert.equal(first.ending,"b");
  assert.equal(last.rate,null);
});
test("negative margins use absolute closeness and breaking is a known result",()=>{
  const [row]=streakSteps([span("d",[-5],true)],1);
  assert.deepEqual([row.close_observed,row.rate,row.broken],[1,0,1]);
  assert.deepEqual(streakSteps([],3),[]);
});
