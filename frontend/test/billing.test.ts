import { test } from 'node:test';
import assert from 'node:assert/strict';
import { billingApi, billingOwner, billingReply, isPlan, isStripeUrl } from '../lib/billing.ts';

test('billingOwner takes the session owner, else gh:<login>, never anything else', () => {
  assert.equal(billingOwner({ owner: 'email:a@b.org', login: 'octo' }), 'email:a@b.org');
  assert.equal(billingOwner({ login: 'octo' }), 'gh:octo');
  assert.equal(billingOwner({ owner: '', login: '' }), null);
  assert.equal(billingOwner({ owner: 42 }), null);
  assert.equal(billingOwner(null), null);
});

test('isPlan accepts only the self-serve monthly plans', () => {
  for (const ok of ['plus', 'pro', 'team']) assert.ok(isPlan(ok), ok);
  for (const bad of ['commercial', 'free', 'internal', 'PRO', '', null, 3]) assert.ok(!isPlan(bad), String(bad));
});

test('isStripeUrl only lets the browser go to https stripe.com pages', () => {
  assert.ok(isStripeUrl('https://checkout.stripe.com/c/pay/cs_test_1'));
  assert.ok(isStripeUrl('https://billing.stripe.com/p/session/test_1'));
  for (const bad of [
    'http://checkout.stripe.com/x',
    'https://stripe.com.evil.example/x',
    'https://evilstripe.com/x',
    'javascript:alert(1)',
    '/billing/success',
    undefined,
  ]) {
    assert.ok(!isStripeUrl(bad), String(bad));
  }
});

test('billingReply passes a Stripe URL and maps refusals to safe messages', () => {
  assert.deepEqual(billingReply(200, { url: 'https://checkout.stripe.com/c/1', session_id: 'cs' }), {
    status: 200,
    body: { success: true, url: 'https://checkout.stripe.com/c/1' },
  });
  // a 200 with a non-Stripe URL is never forwarded
  assert.equal(billingReply(200, { url: 'https://evil.example/' }).status, 502);

  const taken = billingReply(409, { detail: { error: 'already_subscribed', tier: 'pro', message: 'x' } });
  assert.equal(taken.status, 409);
  assert.equal(taken.body.success, false);
  assert.ok(!taken.body.success && taken.body.error === 'already_subscribed');

  // upstream text is not echoed; our own key refused (401) or a 5xx is a 503
  for (const [status, upstream] of [
    [401, { detail: 'invalid API key' }],
    [500, null],
    [502, { detail: 'payment provider returned HTTP 400' }],
  ] as const) {
    const out = billingReply(status, upstream);
    assert.equal(out.status, 503, String(status));
    assert.ok(!out.body.success && !out.body.message.includes('HTTP') && !out.body.message.includes('key'));
  }
  const refused = billingReply(403, { detail: 'only an admin key may act for another owner' });
  assert.ok(refused.status === 403 && !refused.body.success && refused.body.error === 'refused');
});

test('billingApi names the owner through the proxy key, never a bearer key', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: URL, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response('{}');
  }) as unknown as typeof fetch;
  const env = { SDV_API_AUTH_PROXY_KEY: 'pk', SDV_DATA_API_URL: 'https://api.example' };
  await billingApi('/v1/billing/checkout-session', 'email:a@b.org', { tier: 'pro' }, env, fake);
  await billingApi('/v1/billing/portal-session', 'gh:octo', undefined, env, fake);
  assert.equal(calls[0].url, 'https://api.example/v1/billing/checkout-session');
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(h['X-SDV-Proxy-Key'], 'pk');
  assert.equal(h['X-SDV-Owner'], 'email:a@b.org');
  assert.ok(!('Authorization' in h));
  assert.equal(calls[0].init.body, '{"tier":"pro"}');
  assert.equal(calls[1].init.body, undefined);
  await assert.rejects(billingApi('/v1/billing/portal-session', 'gh:octo', undefined, {}, fake), /PROXY_KEY/);
  await assert.rejects(
    billingApi('/v1/billing/portal-session', 'gh:octo', undefined, { SDV_API_AUTH_PROXY_KEY: 'pk', SDV_DATA_API_URL: 'http://api.example' }, fake),
    /not https/
  );
  assert.equal(calls.length, 2);
});
