import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../lib/leagueImport.ts";
import { waivers } from "../lib/waivers.ts";

const league = {
  ...sample,
  roster: [...sample.roster, { team: "A", player: "p3", slot: "Bench" }],
};
const player = (player: string, points: number, pos = "QB") => ({
  player,
  positions: [pos],
  points,
  bye: false,
});
const q = {
  asOf: "2025-10-01T12:00:00Z",
  team: "A",
  slot: "Starter",
  slots: [{ slot: "Starter", accepts: ["QB"] }],
  players: [player("p1", 13), player("p3", 7, "WR")],
  available: [
    player("p2", 45),
    player("p1", 40),
    { ...player("x", 50), bye: true },
    player("y", 19),
    player("z", 28, "WR"),
    player("n", 8),
  ],
};
test("filter all rostered players, inactive adds and negative changes", () => {
  const r = waivers(league, q);
  assert.deepEqual(
    r.ranked.map((p) => [p.Add, p.Drop, p.Gain]),
    [["y", "p3", 6]],
  );
  assert.deepEqual(r.byes, ["x"]);
  assert.equal(r.asOf, q.asOf);
});
test("changing eligible slots recomputes both add and drop, maintaining other starters", () => {
  const slots = [
    { slot: "Starter", accepts: ["WR"] },
    { slot: "Second", accepts: ["QB"] },
  ];
  const first = waivers(league, { ...q, slots }).ranked[0];
  const second = waivers(league, { ...q, slots, slot: "Second" }).ranked[0];
  assert.deepEqual([first.Add, first.Drop, first.Gain], ["z", "p3", 21]);
  assert.deepEqual([second.Add, second.Drop, second.Gain], ["y", "p1", 6]);
});
test("missing baseline totals remain unavailable, malformed snapshots fail", () => {
  const r = waivers(league, {
    ...q,
    players: q.players.map((p) => ({ ...p, bye: true })),
  });
  assert.equal(r.ranked[0].Gain, null);
  for (const patch of [
    { slot: "Unknown" },
    { asOf: "now" },
    { players: q.players.slice(1) },
  ])
    assert.throws(() => waivers(league, { ...q, ...patch }));
});
