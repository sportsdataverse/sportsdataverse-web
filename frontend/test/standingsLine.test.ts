import test from "node:test";
import assert from "node:assert/strict";
import { standingsLine } from "../lib/standingsLine.ts";
const rows = [{code:"A",wins:3,count:3,ties:0,rank:1},{code:"B",wins:2,count:4,ties:0,rank:2},
  {code:"C",wins:0,count:1,ties:1,rank:2},{code:"D",wins:0,count:3,ties:0,rank:4}];
test("tied blocks count every equal team at the threshold",()=>{
  const r=standingsLine(rows,3)!;
  assert.deepEqual([r.at,r.above,r.rate],[2,1,0.5]);
  assert.equal(r.entries[0].losses_tolerated,3);
  assert.equal(r.entries[3].wins_needed,3);
  assert.equal(r.entries[1].rank_after_loss,3);
  assert.equal(r.entries[1].rank_after_win,2);
});
test("perfect and winless targets distinguish impossible and unlimited outcomes",()=>{
  assert.equal(standingsLine(rows,1)!.entries[2].wins_needed,null);
  assert.equal(standingsLine(rows,4)!.entries[3].losses_tolerated,null);
  assert.equal(standingsLine(rows,5),null);
});
