import assert from "node:assert/strict";
import test from "node:test";
import { gameMargins, marginsCsv, marginSides } from "../lib/gameMargins.ts";
import { years } from "../lib/standings.ts";

test("margin adjustments preserve original game order, scores and export context", () => {
  const r = gameMargins({ side: "Away", close: "3", wide: "12", shift: "-3" })!;
  assert.deepEqual([r.scenario.count, r.scenario.changed.length, r.scenario.crossings], [6,4,2]);
  assert.deepEqual(r.scenario.rows.map(row => row.game), r.evidence);
  const csv = marginsCsv(r.query({ detail: "scenario" }))!.split("\r\n");
  assert.equal(csv.length, 7);
  assert.ok(csv[1].includes("record=" + r.evidence[0].ref));
  assert.ok(csv[1].includes(r.source.sha256));
  assert.ok(csv[1].includes('"-3"'));
  assert.equal(marginsCsv(new URLSearchParams("through=2024-10-22&detail=scenario")), null);
  for (const q of ["shift=-0","shift=3&shift=5","shift=21"]) assert.equal(gameMargins(new URLSearchParams(q)), null);
});

test("team margins use the club schedule and the baseline counts each league fixture once", () => {
  const report = gameMargins({})!;
  assert.deepEqual([report.teamCount, report.leagueCount], [93, 1321]);
  assert.deepEqual(report.bands.map(g => [g.wins, g.losses, g.leagueCount]), [[10,10,332],[27,10,534],[30,6,455]]);
  assert.equal(report.selected.gap, (20 / 93 - 332 / 1321) * 100);
  assert.deepEqual(report.teamSpread, { median: 11, p90: 30 });
  assert.deepEqual(report.leagueSpread, { median: 10, p90: 26 });
  assert.equal(report.outside.count, 73);
  for (const season of years) {
    const all = gameMargins({ season })!;
    for (const side of marginSides) {
      const r = gameMargins({ season, side })!;
      assert.equal(r.bands.reduce((n,g) => n + g.leagueCount, 0), all.leagueCount);
      assert.deepEqual(r.bands.map(g => g.benchmark), all.bands.map(g => g.benchmark));
      assert.equal(new Set(r.bands.flatMap(b => b.rows.map(g => g.ref))).size, r.teamCount);
    }
  }
});

test("apply inclusive limits to either sign and update cumulative counts after designation filters", () => {
  const r = gameMargins({ side: "Away", close: "3", wide: "12" })!;
  assert.deepEqual(r.bands.map(g => [g.label,g.wins,g.losses]), [["0–3",4,2],["4–11",10,3],["12+",21,6]]);
  assert.deepEqual(r.sensitivity.map(g => g.count), [0,4,6,9,19,29,35]);
  assert.deepEqual(gameMargins({ close: "4", wide: "6" })!.bands.map(b => b.label), ["0–4","5","6+"]);
  assert.deepEqual([...new Set(r.evidence.map(g => g.scored-g.allowed))].sort((a,b) => a-b), [-3,-2,2,3]);
  assert.ok(r.bands[2].rows.some(g => g.scored - g.allowed === 12));
});

test("ordering changes only the displayed evidence and its CSV", () => {
  const r = gameMargins({ band: "Wide", order: "Widest" })!;
  const sizes = r.evidence.map(g => Math.abs(g.scored - g.allowed));
  assert.deepEqual(sizes, [...sizes].sort((a,b) => b-a));
  const recent = gameMargins(r.query({ order: "Newest" }))!;
  assert.deepEqual(recent.selected, r.selected);
  const dates = recent.evidence.map(g => g.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  const games = marginsCsv(r.query({ detail: "games" }))!.split("\r\n");
  assert.equal(games.length, r.selected.count + 1);
  for (const [i,g] of r.evidence.entries()) {
    assert.ok(games[i+1].includes("record=" + g.ref));
    assert.ok(games[i+1].includes(r.source.sha256));
  }
  const csv = marginsCsv(r.query())!.split("\r\n");
  assert.equal(csv.length, 1 + r.bands.length + r.sensitivity.length);
  assert.equal(csv.filter(row => row.includes('"Band"')).length, 3);
});

test("an opening-day cutoff includes that day but never assigns zero to an unavailable rate", () => {
  const params = { through: "2024-10-22" };
  const r = gameMargins(params)!;
  assert.deepEqual([r.teamCount, r.leagueCount, r.selected.share, r.selected.rate], [1,2,0,null]);
  assert.equal(marginsCsv(r.query({ detail: "games" })), null);
  const idle = gameMargins({ ...params, team: "MIA" })!;
  assert.equal(idle.selected.gap, null);
  assert.deepEqual(idle.teamSpread, { median: null, p90: null });
  assert.equal(marginsCsv(idle.query()), null);
});

test("invalid and duplicate choices do not fall back to default reports", () => {
  for (const q of ["close=0","close=21","close=2.2","wide=51","close=4&wide=5","close=1&close=2",
    "team=unknown","order=foo","band=unknown","side=Within+5","season=2023","through=2025-02-29"]) {
    assert.equal(gameMargins(new URLSearchParams(q)), null);
    assert.equal(marginsCsv(new URLSearchParams(q)), null);
  }
  assert.equal(gameMargins({ band: ["Wide","Wide"] }), null);
  assert.equal(marginsCsv(new URLSearchParams("detail=games&detail=games")), null);
  assert.equal(marginsCsv(new URLSearchParams("detail=other")), null);
});
