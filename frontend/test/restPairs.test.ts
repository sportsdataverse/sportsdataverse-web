import test from "node:test";
import assert from "node:assert/strict";
import { restPairs } from "../lib/restPairs.ts";
const games = [3,-1,4,4].map((margin,i)=>({ref:String(i),date:String(i),margin,points:100+i,
  allowed:100+i-margin,daysOff:i?1:null,side:i===1?"Away":"Home"}));
test("previous matchup survives filters while openers have no comparison",()=>{
  const r=restPairs(games,[games[0],games[2]]);
  assert.equal(r.missing,1);
  assert.equal(r.pairs[0].before,games[1]);
  assert.deepEqual([r.total.rebounds,r.total.scoring,r.total.defending,r.total.change],[1,1,4,5]);
  assert.equal(restPairs(games,[games[0]]).total.change,null);
});
test("venue changes partition adjacent game pairs without dropping flat results",()=>{
  const {total,transitions}=restPairs(games,games);
  assert.equal(transitions.length,3);
  assert.equal(total.flat,1);
  assert.equal(total.reversals,1);
  assert.equal(total.change,1/3);
});
