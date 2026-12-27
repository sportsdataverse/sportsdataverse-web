import test from "node:test";
import assert from "node:assert/strict";
import { changeSamples, notice, previewNotice, type ChangeType, type Subscription } from "../lib/changeNotices.ts";

const source = "nba.team_season_stats";
const initial: Subscription = { source, selected: changeSamples.map(s => s.type), paused: false, history: [] };
const time = "2026-01-01T12:00:00Z";

test("all five published change types have stable, distinct IDs, dates and versions", () => {
  let state = initial;
  for (const sample of changeSamples) {
    const event = notice(source, sample.type);
    assert.deepEqual(event, notice(source, sample.type));
    assert.ok(Number.isFinite(Date.parse(event.effective)));
    assert.ok(event.id.includes(event.version));
    state = previewNotice(state, event, time, false);
    assert.equal(previewNotice(state, event, time, false), state);
  }
  assert.equal(new Set(state.history.map(item => item.event.id)).size, 5);
  assert.throws(() => notice(source, "live-play" as ChangeType));
});

test("a paused, unrelated or deselected subscription cannot deliver or retry", () => {
  const event = notice(source, "final-result");
  const pending = previewNotice(initial, event, time, true);
  assert.equal(previewNotice(pending, event, time, false), pending);
  for (const patch of [{paused: true}, {source: "other"}, {selected: []}]) {
    const blocked = { ...pending, ...patch };
    assert.equal(previewNotice(blocked, event, time, false, true), blocked);
    assert.equal(previewNotice(blocked, notice(source, "new-season"), time, false), blocked);
  }
  const resolved = previewNotice(pending, event, time, false, true);
  assert.equal(resolved.history.length, 1);
  assert.deepEqual(resolved.history[0], {event, at: time, attempts: 2, status: "Previewed"});
  assert.equal(previewNotice(resolved, event, time, false, true), resolved);
});
