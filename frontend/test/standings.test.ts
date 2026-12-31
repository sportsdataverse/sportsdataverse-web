import assert from "node:assert/strict";
import test from "node:test";
import { standings, standingsCsv, years } from "../lib/standings.ts";

test("cutoff is inclusive, ties use competition ranking and a day off preserves the table", () => {
  const first = standings({ through: "2024-10-22" })!;
  assert.equal(first.previous, undefined);
  assert.deepEqual(first.rows.map(t => [t.code, t.rank]), [["BOS",1], ["LAL",1], ["MIN",3], ["NY",3]]);
  assert.equal(first.focus.scored, 132);
  assert.equal(first.focus.allowed, 109);
  assert.equal(first.selected?.change, null);
  const idle = standings({ through: "2024-12-24" })!;
  assert.equal(idle.previous, "2024-12-23");
  assert.equal(idle.next, "2024-12-25");
  assert.deepEqual(idle.focus, standings({ through: idle.previous })!.focus);
});

test("season totals reconcile to each scored club game and designation across all three files", () => {
  let games = 0;
  for (const season of years) {
    const all = standings({ season })!;
    const home = standings({ season, sample: "Home" })!, away = standings({ season, sample: "Away" })!;
    assert.equal(all.next, undefined);
    assert.equal(all.rows.length, 30);
    assert.equal(all.rows.reduce((n,t) => n + t.scored - t.allowed, 0), 0);
    for (const t of all.rows) {
      const h = home.rows.find(r => r.code === t.code)!, a = away.rows.find(r => r.code === t.code)!;
      games += h.count;
      assert.equal(t.count, h.count + a.count);
      assert.equal(t.wins, h.wins + a.wins);
      assert.equal(t.losses, h.losses + a.losses);
      assert.equal(t.scored, h.scored + a.scored);
      assert.equal(t.allowed, h.allowed + a.allowed);
      assert.equal(t.rank, 1 + all.rows.filter(r => r.wins * t.count > t.wins * r.count).length);
    }
  }
  assert.equal(games, 3962);
});

test("weekly comparisons retain filters and apply the minimum separately on both dates", () => {
  const q = { team: "OKC", through: "2024-12-25", sample: "Away" };
  const r = standings(q)!;
  assert.equal(r.selected?.rank, 1);
  assert.equal(r.selected?.change, 1);
  assert.deepEqual([r.focus.wins, r.focus.losses, r.week.length], [11,3,2]);
  assert.ok(r.week.every(g => g.side === "Away" && g.date > "2024-12-18" && g.date <= q.through));
  const emptied = standings({ ...q, min: "41" })!;
  assert.equal(emptied.rows.length, 0);
  assert.equal(emptied.focus.count, 14);
  assert.equal(standingsCsv(emptied.query()), null);
  const close = standings({ ...q, sample: "Within 5" })!;
  assert.ok(close.week.every(g => Math.abs(g.scored - g.allowed) <= 5));
  assert.ok(close.rows.every(t => Math.abs(t.margin!) <= 5));
});

test("scenario downloads keep position and omit insufficient fields", () => {
  const r=standings({goal:"3"})!;
  const csv=standingsCsv(new URLSearchParams("goal=3&detail=line"))!;
  assert.equal(csv.split("\r\n").length,r.rows.length+1);
  assert.ok(csv.includes("goal=3") && csv.includes(r.source.sha256));
  for (const q of ["goal=3&goal=3","goal=2","detail=line&detail=line","through=2024-10-22&goal=15&detail=line"])
    assert.equal(standingsCsv(new URLSearchParams(q)),null);
});

test("downloads preserve the exact report and reject impossible or repeated inputs", () => {
  for (const raw of ["team=XX","team=BOS&team=NY","through=2025-02-29","through=2024-10-21","through=2025-06-23",
    "through=2024-10-22&through=","season=2024&season=2024","min=-10","sample=home","sample=All&sample=All"]) {
    const params = new URLSearchParams(raw);
    assert.equal(standings(params), null);
    assert.equal(standingsCsv(params), null);
  }
  const r = standings({ sample: "Within 5", through: "2024-12-25", min: "5" })!;
  assert.deepEqual(standings(r.query())?.rows, r.rows);
  const data = standingsCsv(r.query())!;
  assert.equal(data.trim().split(/\r?\n/).length, r.rows.length + 1);
  assert.match(data, /2024-12-25/);
  assert.match(data, /creativecommons.org/);
});
