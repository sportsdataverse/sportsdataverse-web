import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { watchRequests } from './lib/browser.mjs';

const req = (method, url) => ({ method: () => method, url: () => url });

test('names the request that kept the page busy, its reply and its age, without the query string', () => {
  let clock = 0;
  const page = new EventEmitter();
  const report = watchRequests(page, () => clock);
  const done = req('GET', 'https://x.test/a.js');
  const stuck = req('POST', 'https://x.test/api/views/post?token=secret');
  const silent = req('GET', 'https://y.test/feed');
  page.emit('request', done);
  page.emit('request', stuck);
  clock = 1000;
  page.emit('request', silent);
  page.emit('requestfinished', done);
  page.emit('response', { request: () => stuck, status: () => 500, headers: () => ({ server: 'Vercel', 'x-vercel-mitigated': 'deny', 'set-cookie': 'secret' }) });
  page.emit('console', { type: () => 'error', text: () => 'Failed https://x.test/z?token=secret', location: () => ({ url: 'https://x.test/z?token=secret' }) });
  page.emit('console', { type: () => 'log', text: () => 'fine', location: () => ({ url: '' }) });
  clock = 90_000;
  const out = report();
  const open = out.split('\n').find((l) => l.includes('still open:'));
  assert.match(open, /POST https:\/\/x\.test\/api\/views\/post \(open 90\.0s, replied 500, body not finished\)/);
  assert.match(open, /GET https:\/\/y\.test\/feed \(open 89\.0s, no reply\)/);
  assert.ok(!open.includes('a.js'));
  // who refused it: the app or Vercel, and no other header
  assert.deepEqual(report.refused(), ['POST https://x.test/api/views/post 500 (server: Vercel, x-vercel-mitigated: deny)']);
  assert.match(out, /console errors: Failed https:\/\/x\.test\/z https:\/\/x\.test\/z/);
  assert.ok(!out.includes('secret') && !out.includes('fine'));
});

test('an aborted request counts as closed', () => {
  const page = new EventEmitter();
  const report = watchRequests(page);
  const r = req('GET', 'https://x.test/a');
  page.emit('request', r);
  page.emit('requestfailed', r);
  assert.match(report(), /still open: none/);
});
