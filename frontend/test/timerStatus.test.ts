import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timerResultBadge } from '../lib/platform/timerStatus.ts';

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
