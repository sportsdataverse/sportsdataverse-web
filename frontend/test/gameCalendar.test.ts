import { test } from "node:test";
import assert from "node:assert/strict";
import { gameCalendar, calendarCsv, months } from "../lib/gameCalendar.ts";
import { records, hasScore } from "../lib/publicLookup.ts";

test("only listed months and valid dimensions are accepted", () => {
  for (const q of ["team=NONE","sample=constructor","measure=score","month=2025-09",
    "month=2025-2","team=BOS&team=BOS","month=2025-03&month=2025-03"]) {
    assert.equal(gameCalendar(new URLSearchParams(q)),null);
    assert.equal(calendarCsv(new URLSearchParams(q)),null);
  }
});

test("leap days, partial months and off-season gaps use archive dates", () => {
  assert.equal(gameCalendar({ month:"2024-02" })!.cells.length,29);
  assert.equal(gameCalendar({ month:"2025-02" })!.cells.length,28);
  const start = gameCalendar({ month:months[0] })!, end = gameCalendar({ month:months.at(-1)! })!;
  assert.equal(start.cells[22],null);
  assert.equal(start.cells[23]!.date,"2023-10-24");
  assert.equal(start.previous,undefined);
  assert.equal(end.cells[13],null);
  assert.equal(end.next,undefined);
  assert.equal(gameCalendar({ month:"2024-06" })!.next,"2024-10");
});

test("all months partition scored games and reconcile every weekday total", () => {
  const scored = records.filter(g => g.kind === "Game" && g.date && hasScore(g.scores));
  const refs = [];
  for (const month of months) {
    const r = gameCalendar({month,measure:"Within 5"})!;
    refs.push(...r.games.map(g => g.ref));
    for (const p of r.periods) {
      const games = scored.filter(g => g.date!.startsWith(month) && new Date(g.date!).getUTCDay() === r.periods.indexOf(p));
      assert.equal(p.games,games.length);
      const close = games.filter(g => hasScore(g.scores) && Math.abs(g.scores[0]-g.scores[1]) <= 5);
      assert.equal(p.value, close.length);
    }
    for (const d of r.days) assert.equal(d.home + d.away + d.ties,d.games.length);
  }
  assert.deepEqual(refs.sort(),scored.map(g => g.ref).sort());
});

test("the measure preserves the sample and tied peak dates", () => {
  const r = gameCalendar({month:"2024-02",team:"BOS",measure:"Within 5"})!;
  assert.equal(r.offset,4);
  assert.equal(r.games.length,10);
  assert.equal(r.points,2286);
  assert.deepEqual(r.leaders.map(d=>d.date),["2024-02-09","2024-02-11"]);
  assert.equal(gameCalendar(r.query({sample:"Away wins"}))!.games.length,5);
  assert.equal(gameCalendar(r.query({month:r.next}))!.games.length,16);
});

test("empty team months have no game export or false peak", () => {
  const query = new URLSearchParams("team=ATL&month=2025-06");
  const r = gameCalendar(query)!;
  assert.equal(r.leaders.length,0);
  assert.equal(r.games.length,0);
  assert.equal(calendarCsv(query)!.trim().split("\n").length,23);
  query.set("detail","games");
  assert.equal(calendarCsv(query),null);
});

test("default downloads keep zero days and duplicate arguments are rejected", () => {
  assert.equal(calendarCsv(new URLSearchParams())!.trim().split("\n").length,32);
  assert.equal(calendarCsv(new URLSearchParams("detail=games"))!.trim().split("\n").length,239);
  assert.equal(calendarCsv(new URLSearchParams("detail=games&detail=games")),null);
  assert.equal(calendarCsv(new URLSearchParams("detail=other")),null);
});

test("monthly team progress download matches the displayed sample and rejects other scopes", () => {
  const params = new URLSearchParams("month=2024-02&team=BOS&detail=ledger");
  const r = gameCalendar(params)!;
  assert.equal(r.ledger!.scored + r.ledger!.conceded, r.points);
  const file = calendarCsv(params)!;
  assert.equal(file.split("\r\n").length, 11);
  assert.ok(file.includes(r.source.sha256));
  params.set("team", "All");
  assert.equal(calendarCsv(params), null);
  assert.equal(calendarCsv(new URLSearchParams("team=ATL&month=2025-06&detail=ledger")), null);
});
