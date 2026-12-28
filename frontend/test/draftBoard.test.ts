import assert from "node:assert/strict";
import test from "node:test";
import { board, draftKey } from "../lib/draftBoard.ts";
import { vault } from "../lib/leagueVault.ts";
import { sample } from "../lib/leagueImport.ts";

const empty = {
  league: "demo",
  sport: "nfl",
  teams: ["A", "B"],
  slots: [{ position: "QB", count: 2 }],
  players: [1, 2, 3].map((i) => ({
    player: "p" + i,
    position: "QB",
    projection: 40 - i,
  })),
  history: [],
};
const keeper = { team: "A", kind: "Keeper", player: "p1" };
const pick = { team: "A", kind: "Pick", player: "p2" };
test("keepers and picks reduce demand and supply and never mutate the pool", () => {
  const after = board({ ...empty, history: [keeper, pick] }, sample);
  assert.deepEqual(
    after.available.map((p) => p.player),
    ["p3"],
  );
  assert.equal(after.needs[0].open, 0);
  assert.equal(after.scarcity[0].Surplus, -1);
  assert.equal(board(empty).available.length, 3);
  for (const h of [
    pick,
    { ...pick, player: "p3" },
    { ...pick, team: "Z", player: "p3" },
  ])
    assert.throws(() => board({ ...empty, history: [keeper, pick, h] }));
});
test("undo persists an owner-only draft and cannot cross leagues or token types", async () => {
  const secret = "a".repeat(48);
  const saved = board({ ...empty, history: [keeper, pick].slice(0, -1) }).data;
  const { token } = await vault(secret, "one", { draft: saved });
  assert.ok(token);
  const reopened = (await vault(secret, "one", { draft: token })).draft;
  assert.deepEqual(reopened, saved);
  assert.equal(board(reopened, sample).available[0].player, "p2");
  const other = { ...sample, id: "other" };
  assert.throws(() => board(reopened, other));
  assert.notEqual(draftKey("one", sample), draftKey("one", other));
  await assert.rejects(vault(secret, "two", { draft: token }));
  await assert.rejects(vault(secret, "one", token));
});
