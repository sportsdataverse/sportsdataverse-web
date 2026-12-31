import assert from "node:assert/strict";
import test from "node:test";
import { splitPairs } from "../lib/splitPairs.ts";
const games=[0,4,1,4,2].map((margin,i)=>({opponent:"A",side:i===0?"Away":"Home",
  rest:i?"One day":"Unknown",points:100+i,allowed:100+i-margin,margin}));
test("prior games are consumed nearest first without reuse",()=>{
  const r=splitPairs(games.slice(0,2),games.slice(2),"Opponent");
  assert.deepEqual(r.pairs.map(p=>p.prior),[games[1],games[0]]);
  assert.deepEqual([r.unusedBefore,r.unusedAfter,r.change],[0,1,0.5]);
  assert.equal(r.scoring!+r.prevention!,r.change);
});
test("a stricter rule can remove a pair, with no false zero from missing history",()=>{
  const r=splitPairs(games.slice(0,2),games.slice(2),"Opponent and designation");
  assert.equal(r.pairs.length,1);
  assert.equal(splitPairs([games[0]],[games[0]],"Designation and rest").change,null);
});
