import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldPosition, clock, punts } from "../lib/studies/football.ts";
test("short field and interception return reconcile with final scores", () => {
  const [home, away] = fieldPosition.run(fieldPosition.example).tables[0].rows;
  assert.equal(home["Missing starts"], 1);
  assert.equal(home["Unknown start points"], 3);
  assert.equal(away.Turnovers, 7);
  assert.equal(away["Starting field"], 5);
  assert.equal(away.Execution, 2);
  assert.throws(() => fieldPosition.run({ ...fieldPosition.example, home: 6 }));
  assert.throws(() =>
    fieldPosition.run({
      ...fieldPosition.example,
      plays: [...fieldPosition.example.plays, fieldPosition.example.plays[0]],
    }),
  );
});
test("ready restart, running clock and legal choices", () => {
  const run = (input: unknown) => clock.run(input).tables[0].rows;
  const x = clock.example;
  assert.deepEqual(
    run(x).map((r) => r.Remaining),
    [8, 18, 15],
  );
  assert.deepEqual(
    run({ ...x, result: "in bounds" }).map((r) => r.Remaining),
    [4, 18, 11],
  );
  assert.equal(run({ ...x, timeouts: 0 }).length, 2);
  assert.equal(
    run({ ...x, result: "in bounds", nextDown: 4, timeouts: 0 }).length,
    1,
  );
  assert.equal(run({ ...x, result: "incomplete" })[0].Remaining, 18);
  assert.equal(run({ ...x, remaining: 5 })[0].Down, null);
  assert.throws(() => run({ ...x, timeouts: -1 }));
});
test("punt components reconcile and missing landing spots stay out of the comparison", () => {
  const x = punts.example;
  const result = punts.run({
    ...x,
    plays: [...x.plays, { ...x.plays[0], play: "P4", landing: null }],
  });
  assert.deepEqual(
    result.tables[1].rows.map((r) => r.Net),
    [45, 50, 38, null],
  );
  assert.equal(result.tables[0].rows[0].Complete, 2);
  assert.equal(result.tables[0].rows[0].Net, 47.5);
  assert.throws(() =>
    punts.run({ ...x, plays: [{ ...x.plays[0], returnYards: 5 }] }),
  );
});
