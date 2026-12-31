import test from "node:test";
import assert from "node:assert/strict";
import { teamMonth } from "../lib/calendarLedger.ts";

const game = { ref: "a", date: "2024-02-28", visiting: "B", hosting: "A", away: "Bees", home: "Aces", host: 100, road: 98 };
const games = [game, { ...game, date: "2024-02-29", ref: "b", visiting: "A", hosting: "B",
  home: "Bees", away: "Aces", host: 104, road: 94 }, { ...game, ref: "c", date: "2024-03-03", host: 90, road: 90 }];

test("team sample ledger switches home and away perspective and counts tied games", () => {
  const r = teamMonth("A", games);
  assert.equal(r.scored, 284);
  assert.equal(r.conceded, 292);
  assert.equal(r.opponents, 1);
  assert.deepEqual(r.rows.map(g => [g.balance, g.meeting, g.daysSince]), [[2,1,null],[-8,2,1],[-8,3,3]]);
  assert.deepEqual(r.segments.map(s => s.games), [3,2,1,2,1,2]);
  assert.equal(r.segments[0].ties, 1);
  assert.equal(teamMonth("B", games).segments[0].net, 8);
});

test("deselected dates cannot become consecutive or count toward earlier meetings", () => {
  const r = teamMonth("A", [games[0], games[2]]);
  assert.equal(r.rows[1].daysSince, 4);
  assert.equal(r.rows[1].meeting, 2);
  assert.equal(teamMonth("C", games).rows.length, 0);
});
