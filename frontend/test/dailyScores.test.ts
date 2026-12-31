import test from "node:test";
import assert from "node:assert/strict";
import { dailyScores, dailyCsv, slates } from "../lib/dailyScores.ts";

test("one appearance per game, competition ranks, and selected score leaders", () => {
  const d = dailyScores({})!;
  assert.equal(d.points, 2348);
  assert.deepEqual([d.count, d.home, d.away, d.ties], [10,4,6,0]);
  assert.deepEqual(d.rows.map(g => g.rank), [1,2,3,4,5,6,6,8,9,10]);
  assert.equal(d.leaders[0].team, "Charlotte Hornets");
  const close = dailyScores({ sample: "Within 5" })!;
  assert.equal(close.rows.length, 1);
  assert.equal(close.points, 257);
  assert.equal(close.leaders[0].team, "Denver Nuggets");
  assert.equal(close.finishes[0].margin, 5);
});

test("all-star scores remain distinct even when the same two teams play twice", () => {
  const d = dailyScores({ date: "2026-02-15" })!;
  assert.deepEqual([d.count, d.clubs, d.finishes.length], [4, 0, 2]);
  assert.equal(new Set(d.rows.map(g => g.ref)).size, 4);
  assert.deepEqual(d.rows.map(g => g.rank), [1,1,3,4]);
  const empty = dailyScores(d.query({sample: "Club games"}))!;
  assert.equal(empty.rows.length, 0);
  assert.equal(empty.count, 4);
  assert.equal(empty.leaders.length, 0);
  assert.equal(empty.next, "2026-02-19");
});

test("off-days preserve the nearest available game dates and calendar export", () => {
  const d = dailyScores({ date: "2025-02-17", sample: "Home wins", order: "Widest" })!;
  assert.equal(d.count, 0);
  assert.equal(d.previous, "2025-02-16");
  assert.equal(d.next, "2025-02-19");
  const next = dailyScores(d.query({date: d.next}))!;
  assert.equal(next.order, "Widest");
  assert.ok(next.rows.every(g => g.host > g.road));
  const params = d.query();
  assert.equal(dailyCsv(params), null);
  params.set("detail", "calendar");
  assert.equal(dailyCsv(params)!.trim().split(/\r?\n/).length, 216);
});

test("all archived dates and scores reconcile with both score perspectives", () => {
  let games = 0, clubs = 0;
  const dates = slates.flatMap(s => s.days);
  assert.equal(new Set(dates).size, 637);
  for (const date of dates) {
    const d = dailyScores({ date, order: "Highest total" })!;
    assert.equal(d.rows.length, d.home + d.away + d.ties);
    assert.ok(d.rows.every((g,i) => g.date === date && (!i || g.total <= d.rows[i-1].total)));
    games += d.rows.length;
    clubs += d.clubs;
  }
  assert.equal(games, 3970);
  assert.equal(clubs, 3962);
});

test("bad dates, repeated arguments, prototype keys and unsupported exports return no report", () => {
  for (const raw of ["date=bad", "date=2025-02-29", "date=2025-07-01", "date=2026-02-15&date=2026-02-15",
    "sample=constructor", "order=__proto__", "order=Closest&order=Closest", "detail=bad", "detail=calendar&detail=calendar"])
    assert.equal(dailyCsv(new URLSearchParams(raw)), null);
  const d = dailyScores({ order: "Widest" })!;
  const csv = dailyCsv(d.query())!;
  assert.equal(csv.trim().split(/\r?\n/).length, 11);
  assert.ok(csv.includes(d.rows[0].ref));
  assert.ok(csv.includes(d.slate.source.sha256));
});
