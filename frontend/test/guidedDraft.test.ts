import { test } from "node:test";
import assert from "node:assert/strict";
import { defaults, prepareRoom, record, scenario } from "../lib/guidedDraft.ts";
const keeper = { team: "A", player: "P1", kind: "Keeper" as const, price: 10 };
const pick = { team: "B", player: "P2", kind: "Pick" as const, price: 30 };
test("header mapping, missing stats and scoring isolation", () => {
  const a = prepareRoom(defaults);
  const b = prepareRoom({
    ...defaults,
    name: "second",
    scoring: "ast=2",
    csv: "ast,position,player\n4,G,P1",
  });
  assert.equal(a.data.players[0].projection, 18);
  assert.equal(b.data.players[0].projection, 8);
  assert.equal(a.missing[0].Player, "P5");
  assert.equal(record(a, keeper).data.history.length, 1);
  assert.equal(b.data.history.length, 0);
});
test("keeper, bid limits, undo and reproducible simulations", () => {
  const room = record(prepareRoom(defaults), keeper);
  assert.throws(() => record(room, keeper));
  assert.throws(() => record(room, { ...pick, price: 200 }));
  const two = record(room, pick);
  assert.deepEqual(record(two), room);
  assert.deepEqual(
    scenario(two, 42, ["A", "B"]),
    scenario(two, 42, ["A", "B"]),
  );
  assert.equal(scenario(two, 42, ["A", "B"]).summary[0].Vacancies, 1);
  assert.throws(() => scenario(two, 42, ["B", "B"]));
});
test("duplicate IDs, broken imports, formulas and incomplete projections are rejected", () => {
  for (const csv of [
    "player,position,pts,ast\nP,G,=4,3",
    "player,position,pts,ast\nP,G,,3",
    "player,position,pts,ast\nP,G,1,2\nP,G,3,4",
    "player,position,pts,pts\nP,G,3,4",
  ])
    assert.throws(() => prepareRoom({ ...defaults, csv }));
});
