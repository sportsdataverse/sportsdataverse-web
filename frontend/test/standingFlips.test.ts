import { test } from "node:test";
import assert from "node:assert/strict";
import { standingFlips, flipCsv } from "../lib/standingFlips.ts";
import { years } from "../lib/standings.ts";

test("Boston counterfactuals re-rank opponents while holding the archive fixed",()=>{
  const r = standingFlips({})!;
  assert.equal(r.scope,93);
  assert.equal(r.eligible.length,10);
  assert.equal(r.steps[0].rank,r.base.selected!.rank);
  const end = r.steps.at(-1)!;
  assert.deepEqual([end.rank,end.best.rank,end.worst.rank],[3,2,3]);
  assert.equal(end.rate,(r.base.focus.wins+3)/93);
  assert.equal(standingFlips({})!.base.focus.wins,r.base.focus.wins);
});
test("bounds contain every nearest-first path in both directions and all seasons",()=>{
  for (const season of years) for (const swing of ["Reverse wins","Reverse losses"]) {
    const r = standingFlips({ season,swing,venue:"Away",limit:"10" })!;
    assert.equal(r.steps[0].rank,r.base.selected!.rank);
    assert.ok(r.eligible.every(g=>g.side==="Away" && g.gap<=5));
    for (const s of r.steps) assert.ok(s.best.rank<=s.rank && s.rank<=s.worst.rank);
  }
});
test("date and minimum apply before reversals and exports",()=>{
  const through = standingFlips({})!.base.first;
  const r = standingFlips({ through,min:"82" })!;
  assert.equal(r.steps.length,0);
  assert.ok(r.eligible.every(g=>g.date<=through));
  assert.equal(flipCsv(new URLSearchParams({through,min:"82",export:"ranks"})),null);
});
test("candidate and path exports agree with the selected sample",()=>{
  for (const s of ["limit=1&limit=3","venue=Road","sample=Away","margin=999","season=2050"]) {
    assert.equal(standingFlips(new URLSearchParams(s)),null);
  }
  const q = new URLSearchParams("limit=10&margin=10&export=games");
  const r = standingFlips(q)!;
  assert.equal(flipCsv(q)!.trim().split("\n").length,19);
  q.set("export","ranks");
  assert.equal(flipCsv(q)!.trim().split("\n").length,12);
  assert.deepEqual(standingFlips(r.params)?.steps,r.steps);
  q.append("export","games");
  assert.equal(flipCsv(q),null);
});
