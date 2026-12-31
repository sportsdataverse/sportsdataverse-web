import assert from "node:assert/strict";
import test from "node:test";
import { breadth, movers, moversDownload } from "../lib/teamMovers.ts";
test("breadth uses the same paired sample for every metric and lower turnovers are favorable",()=>{
  for(const season of ["2025","2026"]) {
    const r=movers({season})!;
    const {teams}=breadth(r);
    assert.equal(teams.length,r.rows.length);
    for (const [i,t] of teams.entries()) {
      assert.equal(t.improved+t.declined+t.flat,8);
      assert.equal(t.gained+t.lost+t.held,8);
      assert.ok(!i || teams[i-1].improved>=t.improved);
      for(const m of t.results){
        assert.equal(m.movement==="Improved",m.metric==="avgTurnovers" ? m.delta<0 : m.delta>0);
        assert.equal(m.opposite,m.places!==0 && m.delta!==0 && (m.movement==="Improved")!==(m.places>0));
      }
    }
  }
});
test("all-measure downloads preserve minimum, releases and links without inventing rows for short samples",()=>{
  const p=new URLSearchParams("season=2026&min=82&detail=breadth");
  const csv=moversDownload(p)!.data;
  const r=movers({season:"2026"})!;
  assert.equal(csv.split("\r\n").length,113);
  assert.ok(csv.includes("metric=avgTurnovers&min=82") && csv.includes(r.prior.source.digest) && csv.includes(r.current.source.digest));
  p.append("detail","breadth");
  assert.equal(moversDownload(p),null);
  assert.equal(moversDownload(new URLSearchParams("detail=unknown")),null);
});
