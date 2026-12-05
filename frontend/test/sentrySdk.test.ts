import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Sentry from '@sentry/nextjs';
import { sentryOptions, TRACE_TARGET } from '../lib/sentryOptions.ts';

// End to end through the real SDK (server build): init with the site's options and a
// transport that keeps every envelope, then check what would have left the process.
// These are the tests that catch an option the installed SDK version ignores.

process.env.NEXT_PUBLIC_SENTRY_DSN = 'https://k@o1.ingest.us.sentry.io/1';
// Built, not written out: frames carry the source lines around the throw.
const ORG_QUERY = 'ORG' + 'QUERY';
const SDV_KEY = 'sdv_' + 'Ab3_-xY9'.repeat(5);

// Request data the SDK filters through dataCollection when it builds an event. (Bodies are
// governed by httpBodies when the HTTP instrumentation reads them, so a body set by hand here
// is checked only in the full-options test, where the scrubber drops request.data.)
const REQUEST_LEAKS = ['SECRETQ', 'cookie-value', 'Boston', '8.8.4.4', 'Bearer xyz'];

// The text around a leak, so a failure on CI says where it came from.
const around = (raw: string, leak: string) => raw.slice(Math.max(0, raw.indexOf(leak) - 300), raw.indexOf(leak) + 60);

type Envelope = [unknown, [{ type: string }, unknown][]];

async function capture(overrides: Record<string, unknown>): Promise<{ raw: string; kinds: Set<string> }> {
  const sent: Envelope[] = [];
  Sentry.init({
    ...sentryOptions(),
    tracesSampleRate: 1,
    release: 'test', // sessions without a release are dropped (CI gets one from GITHUB_SHA)
    ...overrides,
    transport: () => ({
      send: async (envelope: Envelope) => {
        sent.push(envelope);
        return {};
      },
      flush: async () => true,
    }),
  });
  Sentry.withIsolationScope((scope) => {
    scope.setUser({ id: '1', email: 'u@v.io', ip_address: '9.9.9.9' });
    // A release-health session copies the user's IP and id; send one on purpose. (The first
    // test's session is also ended and sent by the second test's init, through the shared
    // scope: that is what checks the hook integration is registered before the others.)
    Sentry.startSession();
    Sentry.captureSession();
    scope.setSDKProcessingMetadata({
      normalizedRequest: {
        url: 'https://www.sportsdataverse.org/api/join/confirm?t=SECRETQ',
        method: 'POST',
        query_string: 't=SECRETQ',
        headers: {
          cookie: 'session=cookie-value',
          authorization: 'Bearer xyz12345678',
          'x-vercel-ip-city': 'Boston',
          'x-forwarded-for': '8.8.4.4',
          'user-agent': 'UA',
        },
        cookies: { session: 'cookie-value' },
        data: '{"email":"body@c.io"}',
      },
    });
    Sentry.startSpan(
      { name: 'GET /api/auth/callback/github?code=SECRETCODE&f.org=' + ORG_QUERY, attributes: { 'url.full': 'https://x.org/cb?code=SECRETCODE', 'user.email': 'u@v.io' } },
      () => {
        Sentry.captureException(new Error(`lookup failed for b@c.io with ${SDV_KEY}`));
      },
    );
  });
  await Sentry.flush(2_000);
  await Sentry.close(1_000);
  const kinds = new Set<string>();
  for (const envelope of sent) for (const [header] of envelope[1]) kinds.add(header.type);
  return { raw: JSON.stringify(sent), kinds };
}

test('dataCollection alone keeps request data out (scrubbing hooks disabled)', async () => {
  const { raw, kinds } = await capture({ beforeSend: undefined, beforeSendSpan: undefined, integrations: undefined });
  assert.ok(kinds.has('event'), `an error event was sent (got ${[...kinds].join(',')})`);
  assert.ok(raw.includes('UA'), 'the allowed user-agent header is kept');
  for (const leak of REQUEST_LEAKS) assert.ok(!raw.includes(leak), `SDK collected ${leak}: ${around(raw, leak)}`);
});

test('with the full options nothing personal leaves: errors, spans, envelope headers', async () => {
  const { raw, kinds } = await capture({});
  for (const kind of ['event', 'span', 'session']) assert.ok(kinds.has(kind), `a ${kind} was sent (got ${[...kinds].join(',')})`);
  for (const leak of [...REQUEST_LEAKS, 'body@c.io', 'SECRETCODE', 'ORGQUERY', 'u@v.io', 'b@c.io', '9.9.9.9', '"did":"1"', SDV_KEY]) {
    assert.ok(!raw.includes(leak), `envelope leaks ${leak}: ${around(raw, leak)}`);
  }
  assert.ok(raw.includes('[Filtered]'), 'the scrubber ran');
});

test('trace headers go only to relative URLs', () => {
  assert.equal(sentryOptions().tracePropagationTargets[0], TRACE_TARGET);
  assert.ok(TRACE_TARGET.test('/api/x'));
  for (const url of ['//x.io/a', 'https://api.stripe.com/v1', 'https://data.sportsdataverse.org/x']) assert.ok(!TRACE_TARGET.test(url), url);
});
