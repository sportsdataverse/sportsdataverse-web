import { test } from "node:test";
import assert from "node:assert/strict";
import { sample, type League } from "../lib/leagueImport.ts";
import { playoffStarts, tradeReplay } from "../lib/studies/fantasy.ts";
const league: League = {
  ...sample,
  sport: "nba",
  roster: [
    ...sample.roster,
    { team: "A", slot: "extra", player: "p3" },
    { team: "A", slot: "third", player: "p4" },
  ],
};
test("two-position starter can switch slots, a full bench is counted, postponements do not count", () => {
  const study = playoffStarts(league);
  const input = structuredClone(study.example);
  input.slots = [
    { slot: "G", accepts: ["G"] },
    { slot: "F", accepts: ["F"] },
  ];
  input.players.forEach((p) => (p.positions = ["G"]));
  input.players[0].positions.push("F");
  input.games[1].postponed = true;
  const [a, b] = study.run(input).tables[1].rows;
  assert.equal(a.Starts, 2);
  assert.equal(a.Unused, 1);
  assert.match(String(a.Starters), /F p1/);
  assert.equal(b.Starts, 0);
  assert.throws(() =>
    study.run({ ...input, games: [...input.games, input.games[0]] }),
  );
  assert.throws(() => playoffStarts(sample).run(input));
});
test("pre-trade projections survive later injury and reflect both teams", () => {
  const study = tradeReplay(sample);
  const input = structuredClone(study.example);
  input.weeks[0].players[1].actual = 0;
  const rows = study.run(input).tables[0].rows;
  assert.deepEqual(
    rows.map((r) => r.Forecast),
    [1, -1],
  );
  assert.deepEqual(
    rows.map((r) => r.Realized),
    [-20, 20],
  );
  input.weeks[0].players[0].published = "2025-10-03T10:00:00Z";
  const report = study.run(input);
  assert.equal(report.tables[0].rows[0].Excluded, 1);
  assert.equal(report.tables[1].rows[0].Forecast, null);
  assert.equal(report.tables[1].rows[0].Realized, -20);
});
test("missing players, unavailable swaps and impossible chronology", () => {
  const study = tradeReplay(league);
  const input = structuredClone(study.example);
  assert.throws(() => study.run({ ...input, send: ["p1", "p3"] }));
  assert.throws(() => study.run({ ...input, cutoff: "2025-10-05T00:00:00Z" }));
  const later = structuredClone(input.weeks[0]);
  later.date = "2025-10-10";
  later.players[0].positions = ["Changed"];
  assert.throws(() => study.run({ ...input, weeks: [...input.weeks, later] }));
  input.weeks[0].players.pop();
  assert.equal(study.run(input).tables[0].rows[0].Compared, 0);
});
