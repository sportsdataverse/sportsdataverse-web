import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heartbeatBadge, timerResultBadge } from '../lib/platform/timerStatus.ts';

test('a run its ExecCondition skipped reads as skipped, not failed', () => {
  assert.equal(timerResultBadge('exec-condition'), 'skipped');
});

test('success is ok, any other result failed, and none unknown', () => {
  assert.equal(timerResultBadge('success'), 'ok');
  for (const r of ['exit-code', 'timeout', 'signal', 'core-dump', 'watchdog', 'oom-kill', 'resources', 'protocol', 'start-limit-hit']) {
    assert.equal(timerResultBadge(r), 'failed', r);
  }
  for (const r of [null, undefined, '']) assert.equal(timerResultBadge(r), 'unknown');
});

test('heartbeatBadge: stale past 26 hours by the clock it is given, not its own', () => {
  const collected_at = '2026-12-24T10:00:00Z';
  const at = Date.parse(collected_at) + 26 * 60 * 60 * 1000;
  assert.equal(heartbeatBadge({ ok: true, collected_at }, at), 'ok');
  assert.equal(heartbeatBadge({ ok: true, collected_at }, at + 1), 'stale');
  assert.equal(heartbeatBadge({ ok: false, collected_at }, at), 'failed');
  assert.equal(heartbeatBadge({ ok: true, collected_at: 'not a date' }, at), 'stale');
});
