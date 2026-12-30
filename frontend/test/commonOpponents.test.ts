import assert from "node:assert/strict";
import test from "node:test";
import { commonOpponents, opponentsCsv } from "../lib/commonOpponents.ts";
import { years } from "../lib/standings.ts";

test("direct meetings are excluded from shared opponents and counted once in evidence", () => {
  const r = commonOpponents({})!;
  assert.deepEqual([r.rows.length, r.one.count, r.two.count, r.direct.count], [28,83,90,10]);
  assert.equal(r.selected!.name, "LA Clippers");
  assert.equal(r.selected!.gap, 29.5);
  const games = [...r.rows.flatMap(x => [...x.a, ...x.b]), ...r.head];
  assert.equal(new Set(games.map(g => g.ref)).size, 183);
  assert.equal(r.head.every(g => g.code === "BOS" && g.opponent === "NY"), true);
  assert.equal(r.equal?.toFixed(3), "3.917");
  assert.equal(r.pooled?.toFixed(3), "4.566");
  assert.equal(opponentsCsv(r.query({ detail: "games" }))!.trim().split(/\r?\n/).length, 184);
});

test("asymmetric schedules use each club's own denominator and swap signs", () => {
  for (const season of years) {
    const r = commonOpponents({ season, team: "OKC", other: "IND" })!;
    const reversed = commonOpponents(r.query({ team: "IND", other: "OKC" }))!;
    assert.equal(r.rows.length, 28);
    assert.ok(Math.abs(r.equal! + reversed.equal!) < 1e-10);
    assert.equal(r.pooled, -reversed.pooled!);
    assert.deepEqual(r.head.map(g => g.ref), reversed.head.map(g => g.ref));
    for (const row of r.rows) {
      const other = reversed.rows.find(t => t.code === row.code)!;
      assert.equal(row.gap + other.gap, 0);
      assert.equal(row.a.length, other.b.length);
      assert.ok(row.a.every(g => g.opponent === row.code && g.code === "OKC"));
    }
  }
});

test("apply the cutoff, designation, and minimum to each team before matching", () => {
  const away = commonOpponents({ sample: "Away", min: "2" })!;
  assert.equal(away.rows.length, 9);
  assert.equal(away.head.length, 10);
  for (const r of away.rows) {
    assert.ok(r.a.length >= 2 && r.b.length >= 2);
    assert.ok([...r.a, ...r.b].every(g => g.side === "Away"));
  }
  const early = commonOpponents({ through: "2024-10-22" })!;
  assert.equal(early.head.length, 1);
  assert.equal(early.pooled, null);
  assert.equal(early.equal, null);
  assert.equal(opponentsCsv(early.query()), null);
  assert.ok(opponentsCsv(early.query({ detail: "games" }))!.includes("Head-to-head"));
  const close = commonOpponents({ sample: "Within 5", through: "2025-04-01" })!;
  assert.ok(close.rows.length);
  assert.ok(close.rows.flatMap(r => [...r.a, ...r.b]).every(g =>
    g.date <= "2025-04-01" && Math.abs(g.scored - g.allowed) <= 5));
});

test("selected opponent and sort persist without restricting the comparison CSV", () => {
  const r = commonOpponents({ order: "Closest", pick: "LAC" })!;
  assert.equal(r.selected!.code, "LAC");
  assert.ok(r.rows.every(x => Math.abs(x.gap) >= Math.abs(r.rows[0].gap)));
  const data = opponentsCsv(r.query({ pick: "LAC" }))!;
  assert.equal(data, opponentsCsv(r.query()));
  assert.equal(data.trim().split(/\r?\n/).length, 29);
  assert.ok(data.includes(r.source.sha256));
});

test("invalid pairs, unsupported days and ambiguous filters fail closed", () => {
  for (const raw of ["team=NY&other=NY","team=BAD","other=PHI&other=NY","through=2025-02-29","min=0",
    "sample=Home&sample=Home","pick=BOS","pick=LAC&pick=LAC","through=2024-10-22&pick=GS","order=other"]) {
    const p = new URLSearchParams(raw);
    assert.equal(commonOpponents(p), null);
    assert.equal(opponentsCsv(p), null);
  }
  assert.equal(commonOpponents({ team: "NY" })!.second.code, "BOS");
  assert.equal(opponentsCsv(new URLSearchParams("detail=games&detail=games")), null);
});
