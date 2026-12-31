import assert from "node:assert/strict";
import test from "node:test";
import { splitTrend } from "../lib/splitTrends.ts";
import { scoringSplits, splitsCsv } from "../lib/scoringSplits.ts";

test("trend uses elapsed days, excludes unknown values, and respects lower-is-better direction", () => {
  const sample = scoringSplits({})!.included.slice(0,5).map((g,i)=>({
    ...g, date:["2025-01-01","2025-01-04","2025-01-08","2025-01-15","2025-01-29"][i],
    diff:[0,null,1,2,4][i], allowed:[110,107,103,96,82][i],
  }));
  const r = splitTrend(sample,"Rest advantage").summary;
  assert.deepEqual([r.selected,r.measured,r.missing,r.weekly_slope,r.median_pair_slope,r.usable_pairs],[5,4,1,1,1,6]);
  const a = splitTrend(sample,"Allowed").summary;
  assert.ok(Math.abs(a.weekly_slope!+7)<1e-12 && Math.abs(a.favorable_weekly_slope!-7)<1e-12);
  assert.equal(splitTrend(sample.slice(0,3),"Rest advantage").summary.weekly_slope,null);
  assert.equal(splitTrend(sample.map(g=>({...g,date:sample[0].date})),"Allowed").summary.weekly_slope,null);
});

test("a single extreme game is traceable, and the median is less sensitive", () => {
  const sample = scoringSplits({})!.included.slice(0,5).map((g,i)=>({...g,margin:i===4 ? 50 : 0}));
  const {summary:s,influence} = splitTrend(sample,"Margin");
  assert.equal(influence?.ref,sample[4].ref);
  assert.equal(s.weekly_without,0);
  assert.equal(s.median_pair_slope,0);
  assert.ok(s.weekly_slope!>0);
});

test("archive trends and windows retain their own samples, query and source in both receipts", () => {
  const r = scoringSplits({metric:"Rest advantage",span:"28"})!;
  const [a,b] = r.periods;
  assert.deepEqual([a.trend.summary.measured,a.trend.summary.missing,a.calendar.compared],[31,2,15]);
  assert.equal(b.calendar.windows[0].prior_games,0);
  assert.deepEqual(scoringSplits(r.query())!.periods,r.periods);
  for (const detail of ["calendar","trends"]) {
    const raw = splitsCsv(r.query({detail}))!;
    assert.equal(raw.split("\r\n").length,94);
    assert.ok(raw.includes(r.source.sha256) && raw.includes("span=28") && raw.includes("metric=Rest+advantage"));
  }
  for (const q of ["span=-1","minimum=0","metric=Points","span=14&span=14","metric=Margin&metric=Scored"]) {
    assert.equal(scoringSplits(new URLSearchParams(q)),null);
    assert.equal(splitsCsv(new URLSearchParams(q+"&detail=calendar")),null);
  }
});
