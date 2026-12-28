import { test } from "node:test";
import assert from "node:assert/strict";
import { impacts, observed } from "../lib/correctionInbox.ts";
import { comparisons, example } from "../lib/revisionView.ts";
import { initialQuery } from "../lib/workspaceQuery.ts";
const versions = example[0].versions.map((v) => ({
  ...v,
  source: "Approved box score",
}));
const series = { label: "A", nba: { game: "101", player: "42" }, versions };
const changes = comparisons([series], Infinity);
const saved = {
  id: "a",
  name: "Player",
  project: "Test",
  query: {
    ...initialQuery("nba", "player_box"),
    column: "athlete_id",
    value: "42",
  },
};
test("only explicit matching game or player filters appear, once per saved ID", () => {
  const game = {
    ...saved,
    id: "b",
    query: { ...saved.query, column: "game_id", value: "101" },
  };
  const other = { ...saved, id: "c", query: { ...saved.query, value: "43" } };
  assert.deepEqual(
    impacts([saved, game, other, saved], changes).map((m) => m.item.id),
    ["a", "b"],
  );
  assert.equal(
    impacts(
      [saved],
      comparisons([{ ...series, versions: example[0].versions }], Infinity),
    ).length,
    0,
  );
  assert.equal(
    impacts([saved], comparisons([series], Date.parse(versions[0].published)))
      .length,
    0,
  );
  assert.equal(
    impacts(
      [saved],
      comparisons(
        [
          {
            ...series,
            versions: versions.map((v) => ({ ...v, available: ["assists"] })),
          },
        ],
        Infinity,
      ),
    ).length,
    0,
  );
});
test("do not infer a result for missing, duplicate or unrelated lines", () => {
  const row = { game_id: 101, athlete_id: 42, points: 0 };
  assert.equal(observed(changes[0], "points", [row]), "0");
  for (const rows of [[], [row, row], [{ ...row, game_id: 201 }]])
    assert.match(observed(changes[0], "points", rows), /No unique/);
  assert.throws(() =>
    comparisons([{ ...series, nba: { game: "", player: "42" } }], Infinity),
  );
});
