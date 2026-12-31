import test from "node:test";
import assert from "node:assert/strict";
import { depthCsv, rosterDepth, teamDepth } from "../lib/rosterDepth.ts";

test("count identifiers once and separate known from unknown positions", () => {
  const t = teamDepth(["PG","F","G-F","ATH","C","PF","PF","C"].map((position,i)=>({
    team:"t", name:"n", ref:"r", position, group:[1,2,3,4,5,6,6,0][i],
  })),"2-2-1",1);
  assert.equal(t.excluded,3);
  assert.equal(t.hybrids,1);
  assert.equal(t.missing,1);
  assert.equal(t.verdict,"Depends on unknown roles");
});

test("peer ranks are tied, season-specific and reproducible", () => {
  const r = rosterDepth({units:"3"})!;
  assert.deepEqual(r.sides.map(s=>[s.rank,s.equal,s.peers.length,s.selected.known.shortage]),[[6,14,30,0],[10,17,30,2]]);
  assert.equal(rosterDepth(r.query)?.path,r.path);
  const [a] = rosterDepth({league:"MBB"})!.sides;
  assert.equal(a.peers.length,700);
  assert.equal(a.covered,122);
  assert.equal(a.peers.filter(t=>t.flexible.covered).length,383);
});

test("exports keep both sides, suppress unused roles and reject ambiguous settings", () => {
  for (const [query,count] of [["export=peers",60],["export=checks",28],["export=checks&pattern=2-3-0",12]] as const) {
    const data = depthCsv(new URLSearchParams(query))!;
    assert.match(data,/sha256/);
    assert.equal(data.trim().split("\n").length,count+1);
  }
  for (const q of ["units=0","units=2&units=2","pattern=toString","a=xyz","name=lee","export=checks"]) {
    assert.equal(depthCsv(new URLSearchParams("export=peers&"+q)),null);
  }
});
