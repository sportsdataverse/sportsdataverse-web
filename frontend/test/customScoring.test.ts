import assert from "node:assert/strict";
import test from "node:test";
import {
  pprProfile,
  projectedPoints,
  scoringProfile,
} from "../lib/customScoring.ts";
import { sample } from "../lib/leagueImport.ts";

const league = {
  ...sample,
  scoring: [
    { stat: "receptions", points: 0 },
    { stat: "fumbles", points: -2 },
  ],
};
const lines = [
  {
    player: "p1",
    position: "TE",
    stats: [
      { stat: "receptions", value: 6 },
      { stat: "fumbles", value: 1 },
    ],
  },
];
test("PPR adds six points and profiles round trip independently of sources", () => {
  const copy = structuredClone({ league, lines });
  const full = pprProfile(league.scoring, 1);
  const result = projectedPoints(
    league,
    lines,
    JSON.parse(JSON.stringify(full)),
  )[0];
  assert.equal(result.summary.Custom, 4);
  assert.equal(result.summary.Change, 6);
  assert.deepEqual({ league, lines }, copy);
});
test("additive bonuses count once at the boundary and respect position", () => {
  const rules = [
    ...league.scoring,
    { stat: "receptions", position: "TE", points: 3, threshold: 6 },
  ];
  const out = projectedPoints(
    league,
    [...lines, { ...lines[0], player: "p2", position: "WR" }],
    rules,
  );
  assert.deepEqual(
    out.map((p) => p.summary.Custom),
    [1, -2],
  );
  assert.deepEqual(
    out[0].contributions.map((c) => c.Points),
    [0, -2, 3],
  );
});
test("missing stats are distinct from zero, with no partial totals", () => {
  const result = projectedPoints(
    league,
    [{ ...lines[0], stats: [{ stat: "fumbles", value: 0 }] }],
    pprProfile(league.scoring, 1),
  )[0];
  assert.equal(result.summary.Custom, null);
  assert.equal(result.summary.League, 0);
  assert.equal(result.summary["Custom status"], "Missing receptions");
});
test("reject unknown or repeated players, duplicate rules and malformed lines", () => {
  for (const input of [
    [...lines, ...lines],
    [{ ...lines[0], player: "bogus" }],
    [{ ...lines[0], stats: [...lines[0].stats, ...lines[0].stats] }],
  ])
    assert.throws(() => projectedPoints(league, input, league.scoring));
  assert.throws(() =>
    scoringProfile.parse([...league.scoring, ...league.scoring]),
  );
});
