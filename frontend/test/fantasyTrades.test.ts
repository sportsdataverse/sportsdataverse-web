import test from "node:test";
import assert from "node:assert/strict";
import { sample } from "../lib/leagueImport.ts";
import { tradePreview } from "../lib/fantasyTrades.ts";
import { bestLineup } from "../lib/fantasyLineup.ts";

const league = {
  ...sample,
  roster: [
    ...sample.roster,
    { team: "A", slot: "Bench", player: "p3" },
    { team: "B", slot: "Bench", player: "p4" },
  ],
};
const player = (player: string, points: number, positions = ["QB"]) => ({
  player,
  points,
  positions,
  bye: false,
});
const q = {
  trade: [
    { team: "A", send: ["p1"] },
    { team: "B", send: ["p2"] },
  ],
  slots: [{ slot: "QB", accepts: ["QB"] }],
  players: [
    player("p1", 23),
    player("p2", 12),
    player("p3", 17),
    player("p4", 16),
  ],
};
test("both teams see their best legal replacement without mutation", () => {
  const original = structuredClone(league);
  const [a, b] = tradePreview(league, q);
  assert.equal(a.change, -6);
  assert.equal(a.starters[0].After, "p3");
  assert.equal(b.change, 7);
  assert.deepEqual(b.bench, ["p4"]);
  assert.deepEqual(league, original);
  assert.equal(
    tradePreview(league, {
      ...q,
      trade: [{ team: "A", send: ["p1", "p3"] }, q.trade[1]],
    })[0].after,
    12,
  );
});
test("wrong ownership, duplicate sends and omitted projections block preview", () => {
  for (const send of [["p4"], ["p1", "p1"], ["p2"]])
    assert.throws(() =>
      tradePreview(league, { ...q, trade: [{ team: "A", send }, q.trade[1]] }),
    );
  assert.throws(() =>
    tradePreview(league, { ...q, players: q.players.slice(1) }),
  );
});
test("flex assignment moves the better player and preserves required negatives", () => {
  const list = [
    player("a", 7, ["QB", "WR"]),
    player("b", 6),
    player("c", -1, ["WR"]),
  ];
  const slots = [...q.slots, { slot: "WR", accepts: ["WR"] }];
  assert.equal(bestLineup(list, slots).points, 13);
  list[0].bye = true;
  assert.equal(bestLineup(list, slots).points, 5);
  list[1].bye = true;
  assert.equal(bestLineup(list, slots).points, null);
});
