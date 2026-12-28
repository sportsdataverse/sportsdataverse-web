import test from "node:test";
import assert from "node:assert/strict";
import { board } from "../lib/draftBoard.ts";
import { vault } from "../lib/leagueVault.ts";
import { sample } from "../lib/leagueImport.ts";

const empty = {
  league: "demo",
  sport: "nfl",
  teams: ["A", "B"],
  auction: { budget: 30, minimum: 1 },
  slots: [
    { position: "QB", count: 2 },
    { position: "WR", count: 2 },
  ],
  players: Array.from({ length: 12 }, (_, i) => ({
    player: String(i),
    position: i < 6 ? "QB" : "WR",
    projection: 100 - i,
  })),
  history: [],
};
const keeper = { team: "A", player: "0", kind: "Keeper", price: 8 };
const buy = { team: "A", player: "6", kind: "Pick", price: 20 };
test("reserves minimum bids before spending and reconciles keeper and purchase prices", () => {
  const initial = board(empty).auction!;
  assert.equal(initial.balances[0]["Maximum bid"], 27);
  const paid = board({ ...empty, history: [keeper, buy] }).auction!;
  assert.deepEqual(paid.balances[0], {
    Team: "A",
    Open: 2,
    Remaining: 2,
    "Maximum bid": 1,
  });
  assert.deepEqual(paid.balances[1], initial.balances[1]);
  assert.equal(
    paid.values.reduce((sum, p) => sum + p.Value, 0),
    32,
  );
  assert.ok(!paid.values.some((p) => p.Player === "0" || p.Player === "6"));
  for (const price of [undefined, -1, 0, 1.5, 21, Number.NaN])
    assert.throws(() =>
      board({ ...empty, history: [keeper, { ...buy, price }] }),
    );
  assert.throws(() => board({ ...empty, auction: { budget: 7, minimum: 2 } }));
});
test("reconciles exact dollars over projected starter ranks, conservative baselines, ties and missing slots", () => {
  const targets = board(empty).auction!.values;
  assert.deepEqual(
    targets.map((t) => t.Gain),
    [4, 4, 3, 3, 2, 2, 1, 1],
  );
  assert.equal(targets.find((t) => t.Player === "0")!.Replacement, 96);
  assert.equal(
    targets.reduce((n, p) => n + p.Value, 0),
    60,
  );
  const flat = board({
    ...empty,
    players: empty.players.slice(0, 3).map((p) => ({ ...p, projection: 5 })),
  }).auction!;
  assert.deepEqual(
    flat.values.map((p) => p.Value),
    [19, 18, 18],
  );
  assert.equal(
    flat.values.reduce((n, p) => n + p.Value, 0),
    60 - 5,
  );
  const full = board({
    ...empty,
    history: [
      keeper,
      buy,
      { ...buy, price: 1, player: "1" },
      { ...buy, price: 1, player: "7" },
    ],
  }).auction!;
  assert.equal(full.balances[0]["Maximum bid"], 0);
  assert.equal(
    full.values.reduce((n, p) => n + p.Value, 0),
    30,
  );
});
test("saved auctions retain prices, league and owner scope, standard boards reject purchases with prices", async () => {
  const d = board({ ...empty, history: [keeper] }, sample);
  const secret = "x".repeat(40);
  const { token } = await vault(secret, "one", { draft: d.data });
  assert.deepEqual(
    board((await vault(secret, "one", { draft: token })).draft, sample),
    d,
  );
  await assert.rejects(vault(secret, "two", { draft: token }));
  assert.throws(() => board(d.data, { ...sample, id: "other" }));
  assert.throws(() =>
    board({ ...empty, auction: undefined, history: [keeper] }),
  );
});
test("every legal purchase reconciles whole dollars across managers and positions", () => {
  for (const minimum of [1, 2, 5])
    for (const budget of [20, 30, 202]) {
      let draft = board({ ...empty, auction: { budget, minimum } });
      for (const player of ["0", "1", "6", "7", "2", "3", "8", "9"]) {
        const a = draft.auction!;
        const active = a.balances.filter((b) => b.Open > 0);
        assert.equal(
          a.values.reduce((s, r) => s + r.Value, 0),
          active.reduce((s, b) => s + b.Remaining, 0),
        );
        const manager = active[0],
          price = manager.Open === 2 ? manager["Maximum bid"] : minimum;
        const history = [
          ...draft.data.history,
          { team: manager.Team, player, kind: "Pick", price },
        ];
        draft = board({ ...draft.data, history });
        const after = draft.auction!.balances.find(
          (r) => r.Team === manager.Team,
        )!;
        assert.equal(after.Remaining, manager.Remaining - price);
        assert.equal(after.Open, manager.Open - 1);
        assert.ok(after.Remaining >= after.Open * minimum);
      }
      assert.deepEqual(draft.auction!.values, []);
    }
});
