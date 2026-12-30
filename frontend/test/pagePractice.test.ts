import test from "node:test";
import assert from "node:assert/strict";
import { exercise, nextRead, pageCount, practiceLog, progress, season, teams, validatePage } from "../lib/pagePractice.ts";

const all = exercise("", false);
type Run = ReturnType<typeof nextRead>;

test("round robin has unique game IDs, balanced venues and bounded challenge sizes", () => {
  assert.equal(season.length, 30);
  assert.equal(new Set(season.map(g => g.id)).size, season.length);
  for (const home of teams) {
    const games = exercise(home, false).rows;
    assert.equal(games.length, 10);
    for (const away of teams) {
      assert.equal(games.filter(g => g.home === home && g.away === away).length, Number(home !== away));
    }
    const close = exercise(home, true).rows;
    assert.ok(close.length && close.length < games.length);
    assert.deepEqual(close, games.filter(g => Math.abs(g.home_score - g.away_score) <= 3));
  }
  assert.equal(exercise("", true).rows.length, 14);
});

test("an invalid limit or offset never becomes a read", () => {
  for (const bad of ["", " ", "-1", "1e0", "0.1", "NaN", "1 0", "Infinity", "99"]) {
    assert.equal(validatePage(bad, "1", 30), null);
    assert.equal(validatePage("0", bad, 30), null);
  }
  assert.equal(validatePage("30", "1", 30), null);
  assert.equal(validatePage("0", "0", 30), null);
  assert.equal(validatePage("0", "11", 30), null);
  assert.deepEqual(validatePage("29", "10", 30), { offset: 29, limit: 10 });
  const empty: Run = [];
  assert.equal(nextRead(all, empty, { offset: -1, limit: 1 }), empty);
});

test("the fit recommendation completes every challenge with no missed rows or quota overrun", t => {
  const request = t.mock.method(globalThis, "fetch", () => { throw Error("local exercise only"); });
  for (const team of ["", ...teams]) for (const close of [true, false]) {
    const task = exercise(team, close);
    let run: Run = [];
    while (run.length <= task.budget) {
      const s = progress(task, run);
      if (s.finished) break;
      assert.ok(s.suggested && s.suggested <= 10);
      assert.equal(s.suggested, Math.ceil(s.missing.length / s.left));
      run = nextRead(task, run, { offset: s.missing[0], limit: s.suggested }, s.inWindow === 2);
    }
    const s = progress(task, run);
    assert.equal(s.complete, true);
    assert.equal(s.repeats, 0);
    assert.ok(s.left >= 0);
    assert.deepEqual([...s.seen], task.rows.map(g => g.id));
    assert.equal(nextRead(task, run, { offset: 0, limit: 10 }), run);
  }
  assert.equal(request.mock.callCount(), 0);
});

test("429 does not consume a practice call or change collection, retry preserves both paging parameters", () => {
  const start = nextRead(all, [], { offset: 0, limit: 8 });
  const middle = nextRead(all, start, { offset: 8, limit: 8 });
  const denied = nextRead(all, middle, { offset: 16, limit: 7 });
  const s = progress(all, denied);
  assert.equal(s.blocked, true);
  assert.equal(s.left, 2);
  assert.equal(s.seen.size, 16);
  const different = { offset: 0, limit: 1 };
  assert.equal(nextRead(all, denied, different), denied);
  const resumed = nextRead(all, denied, different, true);
  assert.deepEqual(resumed.at(-1), {
    offset: 16, limit: 7, status: 200, added: 7, ids: [17, 18, 19, 20, 21, 22, 23], window: 2,
  });
  assert.equal(progress(all, resumed).suggested, 7);
  const log = JSON.parse(practiceLog(all, resumed));
  assert.equal(log.synthetic, true);
  assert.equal(log.collected, 23);
  assert.deepEqual(log.entries, resumed);
});

test("overlaps and short reads count only new IDs, spent runs cannot continue", () => {
  let run = nextRead(all, [], { offset: 26, limit: 10 });
  assert.equal(run[0].ids.length, 4);
  run = nextRead(all, run, { offset: 27, limit: 5 });
  assert.equal(run[1].added, 0);
  const s = progress(all, run);
  assert.equal(s.repeats, 3);
  assert.equal(s.missing[0], 0);
  assert.equal(s.suggested, undefined);
  run = nextRead(all, run, { offset: 0, limit: 10 }, true);
  run = nextRead(all, run, { offset: 10, limit: 10 });
  assert.equal(progress(all, run).finished, true);
  assert.equal(progress(all, run).complete, false);
  assert.equal(nextRead(all, run, { offset: 20, limit: 10 }), run);
});

test("minimum pages matches exhaustive interval covering for every subset of eight rows", () => {
  for (let size = 1; size <= 8; size++) {
    const cost = [0];
    for (let mask = 1; mask < 256; mask++) {
      const rows = Array.from({ length: 8 }, (_, i) => i).filter(i => mask & (1 << i));
      const options = rows.map(i => cost[mask & ~(((1 << size) - 1) << i)] + 1);
      cost.push(Math.min(...options));
      assert.equal(pageCount(rows, size), cost[mask]);
    }
  }
});
