import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FILTERED, scrubEvent, scrubString } from '../lib/sentryScrub.ts';

test('emails are filtered out of free text', () => {
  assert.equal(scrubString('no member for jane.doe+x@example.co.uk here'), `no member for ${FILTERED} here`);
});

test('SportsDataverse API keys, GitHub and Resend tokens and JWTs are filtered', () => {
  const sdv = 'sdv_' + 'A1b2C3d4_-'.repeat(4) + 'xyz';
  assert.equal(scrubString(`bad key ${sdv}`), `bad key ${FILTERED}`);
  assert.equal(scrubString('ghp_' + 'a'.repeat(36)), FILTERED);
  assert.equal(scrubString('github_pat_' + 'a1_'.repeat(10)), FILTERED);
  assert.equal(scrubString('re_' + 'Ab12'.repeat(6)), FILTERED);
  assert.equal(scrubString('eyJhbGciOiJI.eyJzdWIiOiIx.SflKxwRJSMeKKF2QT4'), FILTERED);
});

test('short sdv_ identifiers (module names) are left alone', () => {
  assert.equal(scrubString('sdv_orch failed'), 'sdv_orch failed');
});

test('Authorization values and URL credentials are filtered', () => {
  assert.equal(scrubString('Bearer abcdef123456789'), `Bearer ${FILTERED}`);
  assert.equal(
    scrubString('connect mongodb+srv://admin:hunter2@cluster0.example.net/db'),
    `connect mongodb+srv://${FILTERED}@cluster0.example.net/db`,
  );
});

test('secret-bearing query parameters are filtered, others kept', () => {
  assert.equal(
    scrubString('https://x.org/api/auth/callback/github?code=abc123&state=xyz&page=2'),
    `https://x.org/api/auth/callback/github?code=${FILTERED}&state=${FILTERED}&page=2`,
  );
  assert.equal(scrubString('/api/q?api_key=zzz&season=2025'), `/api/q?api_key=${FILTERED}&season=2025`);
});

test('scrubEvent drops the user, cookies, request bodies and sensitive headers', () => {
  const meta = { capturedSpanScope: new Map() };
  const event = {
    message: 'failed for a@b.io',
    user: { id: '1', email: 'a@b.io', ip_address: '1.2.3.4' },
    request: {
      url: 'https://www.sportsdataverse.org/x?token=t0k',
      cookies: { session: 's' },
      data: '{"email":"a@b.io"}',
      headers: { Authorization: 'Bearer abcdefghijk', 'X-API-Key': 'k', 'User-Agent': 'UA' },
    },
    breadcrumbs: [{ message: 'POST /api/join email=c@d.io' }],
    extra: { nested: { apiKey: 'secret', note: 'fine' } },
    sdkProcessingMetadata: meta,
  };
  const out = scrubEvent(event);
  assert.equal(out.user, undefined);
  assert.equal(out.message, `failed for ${FILTERED}`);
  assert.equal(out.request.url, `https://www.sportsdataverse.org/x?token=${FILTERED}`);
  assert.equal(out.request.cookies, undefined);
  assert.equal(out.request.data, undefined);
  assert.deepEqual(out.request.headers, { Authorization: FILTERED, 'X-API-Key': FILTERED, 'User-Agent': 'UA' });
  assert.equal(out.breadcrumbs[0].message, `POST /api/join email=${FILTERED}`);
  assert.deepEqual(out.extra, { nested: { apiKey: FILTERED, note: 'fine' } });
  assert.equal(out.sdkProcessingMetadata, meta); // passed through by reference
  assert.equal(event.user.email, 'a@b.io'); // input not mutated
});

test('cycles do not loop forever', () => {
  const a: Record<string, unknown> = { msg: 'x' };
  a.self = a;
  const event = { extra: a };
  const out = scrubEvent(event);
  assert.equal(out.extra.self, FILTERED);
});
