import assert from "node:assert/strict";
import test from "node:test";
import { seriesLeads, teamSeries, seriesCsv } from "../lib/teamSeries.ts";
test("switches look through ties and swings use only past meetings, including the initial zero",()=>{
  const r=seriesLeads([{wins:1,losses:0,net:2},{wins:1,losses:1,net:0},
    {wins:1,losses:2,net:-1},{wins:2,losses:2,net:5},{wins:2,losses:3,net:4}],"A","B");
  assert.deepEqual([r.byWins,r.byPoints,r.opposite,r.even],[1,2,1,2]);
  assert.equal(r.drawdown?.off_peak,3);
  assert.equal(r.recovery?.above_low,6);
  assert.equal(r.points[0].above_low,2);
  assert.equal(r.points[1].net_switch,false);
});
test("swapping perspective reverses signed gaps and preserves leaders, provenance and meeting selection",()=>{
  const a=teamSeries({last:"10",side:"Home"})!, b=teamSeries(a.swap)!;
  const view=(t: typeof a)=>seriesLeads(t.rows,t.first.code,t.second.code);
  const first=view(a),second=view(b);
  assert.deepEqual(first.points.map(d=>d.ahead_by_record),second.points.map(d=>d.ahead_by_record));
  assert.equal(first.recovery?.above_low,second.drawdown?.off_peak);
  assert.ok(first.points.every((d,i)=>d.net+second.points[i].net===0));
  const rows=seriesCsv(a.query({detail:"leads"}))!.split("\r\n");
  assert.equal(rows.length,11);
  a.rows.forEach((g,i)=>{
    assert.ok(rows[i+1].includes(g.ref));
    assert.ok(rows[i+1].includes(a.bySeason.find(s=>s.source.year===g.season)!.source.sha256));
  });
});
