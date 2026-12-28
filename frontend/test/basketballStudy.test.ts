import { test } from "node:test";
import assert from "node:assert/strict";
import { runs, shotMap, fouls } from "../lib/studies/basketball.ts";
test("runs retain technical attempts and use corrected credit", () => {
  const r = runs.run(runs.example);
  assert.match(r.tables[0].title, /4–0 from play a/);
  assert.equal(r.tables[0].rows[1].credited, 0);
  assert.equal(r.tables[0].rows[1].away, 1);
  assert.equal(r.tables[0].rows[3].kind, "offensive rebound");
  assert.throws(() =>
    runs.run([...runs.example, { ...runs.example[2], play: "extra" }]),
  );
  assert.throws(() => runs.run([{ ...runs.example[0], home: 3 }]));
});
test("opponent runs start again after a negative margin", () => {
  const a = runs.example[0];
  const out = runs.run([
    a,
    { ...a, team: "away", play: "b", points: 3, away: 3 },
    { ...a, play: "c", home: 4, away: 3 },
    { ...a, play: "d", home: 6, away: 3 },
  ]);
  assert.match(out.tables[0].title, /4–0 from play c/);
  assert.match(out.tables[1].title, /3–0 from play b/);
});
test("shot direction, possession rates, one-shot squares and missing coordinates", () => {
  const map = shotMap.run(shotMap.example);
  assert.equal(map.maps![0].cells.length, 2);
  assert.equal(map.maps![1].cells[0].count, 2);
  assert.equal(map.tables[0].rows[0].Change, 10);
  assert.match(map.note, /1 unlocated/);
  assert.throws(() =>
    shotMap.run({
      ...shotMap.example,
      usual: { ...shotMap.example.usual, attempts: 0 },
    }),
  );
});
test("fouls around halftime and explicit ejection preserve observed minutes", () => {
  const x = fouls.example;
  assert.throws(() => fouls.run({ ...x, starter: false }));
  const report = fouls.run(x);
  assert.match(report.note, /26.5167 minutes/);
  const last = report.tables[0].rows[4];
  assert.equal(last.Fouls, 1);
  assert.equal(last.Status, "Disqualified");
  const cut = fouls.run({
    ...x,
    technicalCounts: true,
    limit: 2,
    events: x.events.slice(0, 4),
  });
  assert.match(cut.note, /21.5167 minutes/);
  assert.throws(() =>
    fouls.run({ ...x, events: [...x.events, { seconds: 1900, event: "in" }] }),
  );
});
