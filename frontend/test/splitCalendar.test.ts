import assert from "node:assert/strict";
import test from "node:test";
import { scoringSplits } from "../lib/scoringSplits.ts";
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

test("equal fractional gains in Toronto scoring select the earlier endpoint", () => {
  const { calendar } = scoringSplits({ season:"2026", team:"Toronto Raptors", metric:"Scored", span:"7" })!.periods[1];
  for (const end of ["2026-02-05", "2026-02-08"]) {
    assert.equal(calendar.windows.find(w => w.end === end)?.change, 52/3);
  }
  assert.equal(calendar.peak?.end, "2026-02-05");
});
