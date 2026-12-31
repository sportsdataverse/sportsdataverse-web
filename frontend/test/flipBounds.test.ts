import { test } from "node:test";
import assert from "node:assert/strict";
import { flipBounds } from "../lib/flipBounds.ts";

test("exact rank envelopes and witnesses agree with exhaustive subsets",()=>{
  const focus = { code:"A",units:12,count:12 };
  const clubs = [focus,{code:"B",units:9,count:8},{code:"C",units:13,count:13},{code:"D",units:2,count:2}];
  const games = ["B","B","C","D","C"].map((opponent,i)=>({opponent,ref:String(i)}));
  for (const delta of [-1,1]) for (const min of [1,5]) for (let k=0;k<=games.length;k++) {
    const rate = (focus.units/2+delta*k)/focus.count;
    const rank = (refs:string[]) => 1+clubs.slice(1).filter(c=>{
      const reversals = refs.filter(r=>games[+r].opponent===c.code).length;
      return c.count>=min && (c.units/2-delta*reversals)/c.count > rate;
    }).length;
    const ranks = Array.from({length:32},(_,mask)=>games.filter((_,i)=>mask & (1<<i)).map(g=>g.ref))
      .filter(set=>set.length===k).map(rank);
    const { best,worst } = flipBounds(clubs,games,focus,delta,k,min);
    assert.deepEqual([best.rank,worst.rank],[Math.min(...ranks),Math.max(...ranks)]);
    for (const path of [best,worst]) {
      assert.equal(path.refs.length,k);
      assert.equal(new Set(path.refs).size,k);
      assert.equal(rank(path.refs),path.rank);
    }
  }
});
