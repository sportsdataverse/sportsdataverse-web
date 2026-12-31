import { test } from "node:test";
import assert from "node:assert/strict";
import { distribution, scoreBand, practice } from "../lib/csvDistribution.ts";
import { parseCsv } from "../lib/csvProfile.ts";

const options = {field:1,marker:"NA",unique:true,bins:5,factor:1.5} as const;
const sample = distribution(parseCsv(practice),options).data!;
test("closed score band preserves ties, open band counts them in the tails",()=>{
  const closed = scoreBand(sample,"14","16",false)!;
  assert.deepEqual([closed.below,closed.count,closed.above,closed.ties_at_bounds],[2,4,2,3]);
  assert.equal(closed.median,14.5);
  assert.equal(closed.share_pct,50);
  const open = scoreBand(sample,"14","16",true)!;
  assert.deepEqual([open.below,open.count,open.above,open.median],[4,1,3,15]);
});
test("a point band counts each boundary tie once and empty ranges have no median",()=>{
  assert.equal(scoreBand(sample,"14","14",false)?.ties_at_bounds,2);
  assert.equal(scoreBand(sample,"0","2",false)?.median,null);
  assert.equal(scoreBand(sample,"14","14",true),null);
});
test("invalid bounds and small decimal presets",()=>{
  for(const low of ["","13a","0xff","5e700","1e-500","19"])
    assert.equal(scoreBand(sample,low,"18",false),null);
  const tiny = distribution(parseCsv("id,x\na,0.00000001\nb,0.00000001"),options).data!;
  assert.equal(scoreBand(tiny,String(tiny.summary.q1),String(tiny.summary.q3),false)?.count,2);
});
