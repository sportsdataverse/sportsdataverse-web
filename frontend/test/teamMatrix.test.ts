import { test } from "node:test";
import assert from "node:assert/strict";
import { columns, teamMatrix, matrixCsv } from "../lib/teamMatrix.ts";
import { years, leagueSample } from "../lib/standings.ts";

test("invalid teams and ambiguous values fail closed", () => {
  for (const q of ["other=BOS","team=NONE","show=score","season=9999","min=0","sample=Live","through=2025-02-29","team=BOS&team=BOS"]) {
    assert.equal(teamMatrix(new URLSearchParams(q)),null);
    assert.equal(matrixCsv(new URLSearchParams(q)),null);
  }
  assert.equal(teamMatrix({sample:["All","Home"]}),null);
});

test("all opponent columns appear once, net ranks share ties", () => {
  const r = teamMatrix({})!;
  assert.equal(new Set(columns.flat().map(t => t.code)).size,30);
  for (const row of r.rows) {
    assert.equal(row.rank,1 + r.rows.filter(t => t.net > row.net).length);
    assert.equal(row.qualified.length, row.ahead + row.even + row.behind);
  }
});

test("independent scans reproduce every matchup across seasons and designations", () => {
  for (const season of years) for (const sample of ["All","Home","Away","Within 5"]) {
    const report = teamMatrix({season, sample, min:"2"})!;
    const lines = leagueSample(season,"All","")!.all;
    for (const row of report.rows) {
      let net = 0;
      for (const c of row.cells.values()) {
        const raw = lines.filter(g => row.code === g.code && g.opponent === c.code &&
          (sample === "All" || g.side === sample || (sample === "Within 5" && Math.abs(g.scored-g.allowed) <= 5)));
        assert.equal(c.count,raw.length);
        const diff = raw.reduce((n,g) => n + Math.sign(g.scored-g.allowed),0);
        assert.equal(c.wins-c.losses,diff);
        if (raw.length >= 2) net += Math.sign(diff);
      }
      assert.equal(row.net,net);
    }
  }
});

test("opposite designations preserve games and reverse margins", () => {
  const a = teamMatrix({sample:"Home",min:"2"})!, b = teamMatrix({team:"NY",other:"BOS",sample:"Away",min:"2"})!;
  assert.deepEqual(a.cell.meetings.map(g=>g.ref), b.cell.meetings.map(g=>g.ref));
  assert.equal(a.cell.margin,11.4);
  assert.equal(b.cell.margin,-11.4);
  assert.equal(a.focus.rank,4);
  assert.equal(b.focus.rank,3);
  assert.equal(teamMatrix(a.query())!.cell.count,5);
});

test("early cutoffs retain unranked rows and below-threshold games", () => {
  const through = teamMatrix({})!.first;
  const r = teamMatrix({through,min:"5"})!;
  assert.equal(r.ranked,0);
  assert(r.rows.every(t=>t.rank === null));
  assert.equal(r.cell.count,1);
  assert.equal(r.cell.result,null);
  assert.equal(matrixCsv(new URLSearchParams({through,team:"ATL",detail:"games"})),null);
});

test("export all directed pairs or the chosen meetings", () => {
  assert.equal(matrixCsv(new URLSearchParams())!.trim().split("\n").length,871);
  assert.equal(matrixCsv(new URLSearchParams("detail=games"))!.trim().split("\n").length,11);
  assert.equal(matrixCsv(new URLSearchParams("detail=games&detail=games")),null);
  assert.equal(matrixCsv(new URLSearchParams("detail=bad")),null);
});

test("opponent influence downloads track minimum and cutoff", () => {
  const r = teamMatrix({ sample: "Home", min: "2" })!;
  const p = r.query();
  p.set("detail", "influence");
  assert.equal(matrixCsv(p)!.split("\r\n").length, 1 + r.focus.qualified.length);
  p.set("through", r.first);
  p.set("min", "5");
  assert.equal(matrixCsv(p), null);
});
