import { test } from 'node:test';
import assert from 'node:assert/strict';
import { originAllowed, requestHost } from '../lib/originCheck.ts';

const HOST = 'www.sportsdataverse.org';

test('safe methods pass whatever the origin', () => {
  for (const m of ['GET', 'head', 'OPTIONS']) assert.equal(originAllowed(m, 'https://evil.example', HOST), true);
});

test('a same-origin write passes; a cross-origin one is refused', () => {
  assert.equal(originAllowed('POST', 'https://www.sportsdataverse.org', HOST), true);
  assert.equal(originAllowed('POST', 'https://WWW.SportsDataverse.org', 'WWW.sportsdataverse.org'), true);
  assert.equal(originAllowed('POST', 'https://evil.example', HOST), false);
  assert.equal(originAllowed('POST', 'https://www.sportsdataverse.org.evil.example', HOST), false); // suffix, not a match
  assert.equal(originAllowed('DELETE', 'https://sportsdataverse.org', HOST), false); // apex is another origin
  assert.equal(originAllowed('POST', 'http://localhost:3000', 'localhost:3000'), true);
  assert.equal(originAllowed('POST', 'http://localhost:3001', 'localhost:3000'), false);
});

test('an opaque or garbled origin, or no host, is refused', () => {
  assert.equal(originAllowed('POST', 'null', HOST), false);
  assert.equal(originAllowed('POST', 'not a url', HOST), false);
  assert.equal(originAllowed('POST', 'https://www.sportsdataverse.org', null), false);
});

test('no Origin header (curl, CI bearer callers) is left to the route', () => {
  assert.equal(originAllowed('POST', null, HOST), true);
});

test('requestHost prefers the first x-forwarded-host hop', () => {
  assert.equal(requestHost(new Headers({ host: 'internal', 'x-forwarded-host': `${HOST}, proxy` })), HOST);
  assert.equal(requestHost(new Headers({ host: HOST })), HOST);
});
