import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../lib/leagueImport.ts";
import { playoffOdds } from "../lib/playoffs.ts";
const league = {
  ...sample,
  teams: Array.from("ABCDEFGH", (id) => ({ id, name: id })),
};
const game = {
  week: 1,
  state: "final",
  a: "A",
  b: "B",
  scoreA: 20,
  scoreB: 10,
};
const setup = {
  seed: 2,
  berths: 1,
  deviation: 10,
  tiebreak: "points",
  games: [game],
};
test("clinched and eliminated teams retain locked outcomes", () => {
  const r = playoffOdds(sample, {
    ...setup,
    games: [
      game,
      { ...game, week: 2, state: "locked" },
      { ...game, week: 3, state: "projected" },
    ],
  });
  assert.deepEqual(
    r.teams.map((t) => t.qualified),
    [r.runs, 0],
  );
});
test("six berths are conserved and the seeded draw repeats", () => {
  const games = [..."ABCD"].map((a, i) => ({
    ...game,
    a,
    b: "EFGH"[i],
    state: "projected",
  }));
  const q = { ...setup, berths: 6, games };
  const result = playoffOdds(league, q);
  assert.equal(
    result.teams.reduce((s, t) => s + t.probability, 0),
    6,
  );
  assert.equal(result.impact.length, 4);
  assert.deepEqual(
    result,
    playoffOdds(league, { ...q, games: games.reverse() }),
  );
});
test("points break ties and invalid weeks or participants fail", () => {
  const games = [game, { ...game, week: 2, scoreA: 10, scoreB: 22 }];
  assert.equal(
    playoffOdds(sample, { ...setup, games }).teams[1].qualified,
    1024,
  );
  assert.equal(
    playoffOdds(sample, { ...setup, games, tiebreak: "id" }).teams[0].qualified,
    1024,
  );
  for (const patch of [{ a: "B" }, { a: "Z" }, { week: 0 }])
    assert.throws(() =>
      playoffOdds(sample, { ...setup, games: [{ ...game, ...patch }] }),
    );
});
