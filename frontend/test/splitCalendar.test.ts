import assert from "node:assert/strict";
import test from "node:test";
import { splitCalendar } from "../lib/splitCalendar.ts";

function row(day:number,value:number|null) {
  return { day, value, ref:String(day), date:new Date(day*86_400_000).toISOString().slice(0,10) };
}
test("adjacent calendar blocks count actual measured games and invert allowed change", () => {
  const c = splitCalendar([row(0,300),row(1,4),row(5,8),row(7,null),row(8,0),row(14,4),row(16,600)],7,2,-1);
  const w = c.windows[5];
  assert.equal(w.prior_refs,"1 5 7");
  assert.equal(w.refs,"8 14");
  assert.deepEqual([w.prior_mean,w.prior_games,w.prior_observed,w.prior_missing],[6,3,2,1]);
  assert.deepEqual([w.mean,w.change,w.favorable_change],[2,-4,4]);
  assert.equal(c.windows[0].mean,null);
  assert.equal(c.windows[0].change,null);
});

test("tied endpoints favor earlier dates, duplicate dates yield one window and empty sets stay empty", () => {
  const c = splitCalendar([row(1,3),row(1,3),row(8,3),row(8,3),row(15,3),row(15,3)],7,2,1);
  assert.deepEqual([c.windows.length,c.compared,c.peak?.end],[3,2,"1970-01-09"]);
  assert.equal(splitCalendar([],14,2,1).latest,undefined);
});
