import test from "node:test";
import assert from "node:assert/strict";
import { bestBall } from "../lib/bestBall.ts";
import { sample } from "../lib/leagueImport.ts";

const league = {
  ...sample,
  roster: [
    { team: "A", slot: "r1", player: "dual" },
    { team: "A", slot: "r2", player: "runner" },
    { team: "A", slot: "r3", player: "reserve" },
    { team: "B", slot: "r1", player: "catcher" },
    { team: "B", slot: "r2", player: "back" },
  ],
};
const p = (
  player: string,
  positions: string[],
  ...weeks: (number | null)[]
) => ({ player, positions, deviation: 0, weeks });
const q = {
  seed: 33,
  teams: ["A", "B"],
  slots: [
    { slot: "Flex", accepts: ["WR", "RB"] },
    { slot: "WR", accepts: ["WR"] },
  ],
  players: [
    p("dual", ["WR", "RB"], 18, null),
    p("runner", ["RB"], 16, 5),
    p("reserve", ["WR"], 7, -1),
    p("catcher", ["WR"], 11, 8),
    p("back", ["RB"], 10, 4),
  ],
};

test("flex optimization matches exhaustive scoring without duplicate starters", () => {
  const original = structuredClone(q);
  const { sample, summary } = bestBall(league, q);
  assert.deepEqual(q, original);
  for (const w of [0, 1]) {
    const rows = sample.filter((r) => r.Week === w + 1 && r.Team === "A");
    const pool = q.players.slice(0, 3).filter((p) => p.weeks[w] !== null);
    const scores = pool.flatMap((a) =>
      pool
        .filter((b) => b !== a && b.positions.includes("WR"))
        .map((b) => a.weeks[w]! + b.weeks[w]!),
    );
    assert.equal(
      rows.reduce((total, r) => total + r.Points, 0),
      Math.max(...scores),
    );
    assert.equal(new Set(rows.map((r) => r.Player)).size, 2);
  }
  assert.deepEqual(summary[0], {
    Team: "A",
    "Win %": 100,
    P10: 38,
    P50: 38,
    P90: 38,
    Vacancies: 0,
  });
  assert.equal(
    sample.find((r) => r.Team === "A" && r.Week === 2 && r.Slot === "WR")!
      .Eligible,
    1,
  );
});
test("seeded outcomes replay regardless of player order and exclude byes", () => {
  const players = q.players.map((p) => ({ ...p, deviation: 4 }));
  const a = bestBall(league, { ...q, players });
  assert.deepEqual(
    a,
    bestBall(league, { ...q, players: players.toReversed() }),
  );
  assert.notDeepEqual(
    a.summary,
    bestBall(league, { ...q, players, seed: 0 }).summary,
  );
  assert.ok(a.summary.every((r) => r.P10 < r.P50 && r.P50 < r.P90));
  assert.ok(a.sample.every((r) => r.Week !== 2 || r.Player !== "dual"));
});
test("missing, duplicate, foreign and oversized inputs fail without treating absent scores as zero", () => {
  for (const patch of [
    { teams: ["A", "A"] },
    { teams: ["A", "Z"] },
    { slots: [q.slots[0], q.slots[0]] },
    { players: q.players.slice(1) },
    { players: [...q.players, q.players[0]] },
    { players: [...q.players, p("foreign", ["RB"], 1, 2)] },
    { seed: -1 },
    { players: [...q.players.slice(1), p("dual", ["WR"], 10)] },
    { players: q.players.map((r) => ({ ...r, weeks: Array(23).fill(10) })) },
  ])
    assert.throws(() => bestBall(league, { ...q, ...patch }));
});
test("unavailable rosters flag vacancies and split ties", () => {
  const result = bestBall(league, {
    ...q,
    players: q.players.map((r) => ({ ...r, weeks: [null] })),
  });
  assert.ok(result.sample.every((r) => r.Player === null && r.Eligible === 0));
  assert.ok(
    result.summary.every((r) => r.Vacancies === 2 && r["Win %"] === 50),
  );
});
