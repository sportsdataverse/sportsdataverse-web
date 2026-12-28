import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { TIERS } from '../lib/tiers.ts';
import { billingApi, billingBody, billingNext, billingOwner, billingPost, billingReply, canChangePlan, isPlan, isStripeUrl, TERMS_VERSION } from '../lib/billing.ts';

test('billingOwner takes the session owner, else gh:<login>, never anything else', () => {
  assert.equal(billingOwner({ owner: 'email:a@b.org', login: 'octo' }), 'email:a@b.org');
  assert.equal(billingOwner({ login: 'octo' }), 'gh:octo');
  // sdv-db takes only lowercase gh: owners; GitHub logins keep their case
  assert.equal(billingOwner({ owner: 'gh:AKeaswaran', login: 'AKeaswaran' }), 'gh:akeaswaran');
  assert.equal(billingOwner({ login: 'Octo' }), 'gh:octo');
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
  // no error code is ours, so a 503: the proxy switched off, a route sdv-db doesn't
  // have yet, a body it rejects
  for (const [status, detail] of [
    [403, 'acting for an owner is not enabled'],
    [404, 'Not Found'],
    [422, 'tier must be one of plus, pro, team'],
  ] as const) {
    assert.equal(billingReply(status, { detail }).status, 503, String(status));
  }
  const none = billingReply(404, { detail: { error: 'no_billing_account' } });
  assert.ok(none.status === 404 && !none.body.success && none.body.error === 'no_billing_account');
  const noRow = billingReply(403, { detail: { error: 'no_self_serve_account' } });
  assert.ok(!noRow.body.success && noRow.body.message === "This account can't buy a plan on the website; contact us.");
  // refusals a retry can't fix never say "try again"
  const early = billingReply(403, { detail: { error: 'checkout_not_open', message: 'x' } });
  assert.ok(early.status === 403 && !early.body.success && early.body.message === 'Plans go on sale at launch.');
  for (const code of ['no_self_serve_account', 'something_new']) {
    const out = billingReply(403, { detail: { error: code } });
    assert.ok(out.status === 403 && !out.body.success && out.body.error === code, code);
    assert.ok(!out.body.message.includes('try again'), code);
  }
  const busy = billingReply(429, { detail: 'too many open checkouts; finish or wait for one' });
  assert.ok(busy.status === 429 && !busy.body.success && busy.body.error === 'too_many');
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
  assert.equal(calls[0].init.redirect, 'error'); // the proxy key never follows a redirect
  await assert.rejects(billingApi('/v1/billing/portal-session', 'gh:octo', undefined, {}, fake), /PROXY_KEY/);
  await assert.rejects(
    billingApi('/v1/billing/portal-session', 'gh:octo', undefined, { SDV_API_AUTH_PROXY_KEY: 'pk', SDV_DATA_API_URL: 'http://api.example' }, fake),
    /not https/
  );
  assert.equal(calls.length, 2);
});

const rows = Object.values(TIERS).map((t) => ({
  tier: t.name, label: t.label, quota: t.monthlyCalls, rate_per_min: t.perMinute, max_rows: t.maxRows,
  max_keys: 1, price_usd_month: t.priceFrom ? null : t.priceUsd, price_from_usd_month: t.priceFrom ? t.priceUsd : null,
  max_streams: t.live ? 4 : 0, features: ["historical", ...(t.paidTables ? ["game_reports","transfer_portal","player_projections"] : []),
    ...(t.bulkExport ? ["bulk_export"] : []), ...(t.live ? ["graphql","live","live_feed"] : [])],
}));
const scale = { ...rows[3], label: "Scale", tier: "scale", price_usd_month: 30, quota: 300000, max_rows: 15000, rate_per_min: 450, features: [...rows[3].features,"graphql"] };

function fakeApi(status: number, body: unknown, headers: Record<string, string> = {}, plans: unknown = [...rows, scale]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: URL, init: RequestInit) => {
    if (url.pathname === '/v1/plans') {
      assert.equal(init.headers, undefined);
      assert.equal(init.redirect, 'error');
      assert.equal(init.cache, 'no-store');
      return Response.json(plans);
    }
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status, headers });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

const ENV = { SDV_CHECKOUT_ENABLED: '1', SDV_API_AUTH_PROXY_KEY: 'pk', SDV_DATA_API_URL: 'https://api.example' };
const open = async () => null;

test('closed checkout, a disabled signup or a stale offer cannot reach Stripe. Portal home remains accessible', async () => {
  const body = { tier: 'pro', terms_version: TERMS_VERSION };
  const api = fakeApi(200, {url: 'https://billing.stripe.com/p/test'});
  const deps = { limited: open, fetchImpl: api.fetchImpl, env: ENV };
  const session = { login: 'octo' };
  for (const env of [{...ENV, SDV_CHECKOUT_ENABLED: undefined}, {...ENV, SDV_SIGNUP_ENABLED: '0'}]) {
    assert.equal((await billingPost('checkout', session, body, {...deps, env})).status, 403);
  }
  assert.equal((await billingPost('checkout', session, body, {...deps, signupOpen: () => false})).status, 403);
  const env = {...ENV, VERCEL_ENV: 'preview', SDV_SCALE_TEST: '1'};
  for (const plans of [null, rows, [...rows, {...scale, price_usd_month: 15}], [...rows, {...scale, features: [...scale.features, 'live']} ]]) {
    const stale = fakeApi(200, {}, {}, plans);
    assert.equal((await billingPost('checkout', session, {...body, tier: 'scale'}, {...deps, env, fetchImpl: stale.fetchImpl})).status, 503);
    assert.equal(stale.calls.length, 0);
  }
  for (const target of [undefined, 'https://DATA.sportsdataverse.org.:443/', 'http://api.example', 'https://user@api.example']) {
    const unsafe = {...deps, env: {...env, SDV_DATA_API_URL: target}, log: () => {}};
    assert.equal((await billingPost('checkout', session, body, unsafe)).status, 403);
    assert.equal((await billingPost('portal', session, {}, unsafe)).status, 503);
  }
  assert.equal(api.calls.length, 0);
  assert.equal((await billingPost('portal', session, {}, {...deps, env: {...ENV, SDV_CHECKOUT_ENABLED: '0'}})).status, 200);
});

test('Scale checkout is restricted to opted-in previews and still requires current terms', async () => {
  const api = fakeApi(200, {url: 'https://checkout.stripe.com/c/test'});
  const post = (deployment: string, flag: string, agreed = true) => billingPost('checkout',
    {owner: 'gh:customer'}, {tier: 'scale', terms_version: agreed ? TERMS_VERSION : null},
    {limited: open, fetchImpl: api.fetchImpl, env: {...ENV, VERCEL_ENV: deployment, SDV_SCALE_TEST: flag}});
  assert.equal((await post('production','1')).status, 422);
  assert.equal((await post('preview','0')).status, 422);
  assert.equal((await post('preview','1',false)).status, 422);
  assert.equal(api.calls.length, 0);
  assert.equal((await post('preview','1')).status, 200);
  assert.equal(api.calls[0].init.body, billingBody('scale'));
});

test('billingPost: signed out, a bad plan or the limiter stop it before the Data API', async () => {
  const api = fakeApi(200, { url: 'https://checkout.stripe.com/c/1' });
  const deps = { limited: open, env: ENV, fetchImpl: api.fetchImpl, log: () => {} };
  assert.equal((await billingPost('checkout', null, { tier: 'pro' }, deps)).status, 401);
  assert.equal((await billingPost('portal', {}, null, deps)).status, 401);
  for (const tier of ['free', 'commercial', undefined]) {
    assert.equal((await billingPost('checkout', { login: 'octo' }, { tier, terms_version: TERMS_VERSION }, deps)).status, 422);
  }
  const limited = await billingPost('checkout', { login: 'octo' }, { tier: 'pro', terms_version: TERMS_VERSION }, {
    ...deps,
    limited: async (owner) =>
      owner === 'gh:octo' ? new Response('slow down', { status: 429, headers: { 'Retry-After': '30' } }) : null,
  });
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get('Retry-After'), '30');
  const body = await limited.json();
  assert.ok(body.success === false && body.error === 'too_many' && typeof body.message === 'string');
  assert.equal(api.calls.length, 0);
});

test('billingPost: no agreement to the current terms, no sale: the Data API is never asked', async () => {
  const api = fakeApi(200, { url: 'https://checkout.stripe.com/c/1' });
  for (const terms_version of [undefined, null, '', true, 'draft-2026-01-01']) {
    const res = await billingPost('checkout', { login: 'octo' }, { tier: 'pro', terms_version }, { limited: open, env: ENV, fetchImpl: api.fetchImpl });
    const body = await res.json();
    assert.deepEqual([res.status, body.error], [422, 'terms_not_agreed'], String(terms_version));
    assert.deepEqual(billingNext(res.status, body, '/pricing'), { message: body.message });
  }
  assert.equal(api.calls.length, 0);
});

// A sale records the version alone, so one version must always mean one text. If this fails you changed /terms,
// /api-terms or the privacy policy buyers agree to: give them a new TERMS_VERSION in lib/billing.ts, check the box's words, then put the new pair here.
test('a terms version names one text, in a form sdv-db accepts', () => {
  const text = ['terms-of-use', 'api-terms', 'privacy-policy-draft']
    .map((f) => readFileSync(new URL(`../static_pages/${f}.mdx`, import.meta.url), 'utf8').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\s+/g, ' '))
    .join('\n');
  assert.match(TERMS_VERSION, /^(draft-)?\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual([TERMS_VERSION, createHash('sha256').update(text).digest('hex').slice(0, 16)], ['draft-2026-12-26', '52f8f9ad830f9d4b']);
});

test('the checkout button is a form whose terms box is required and links the terms', () => {
  const src = readFileSync(new URL('../components/site/BillingButton.tsx', import.meta.url), 'utf8');
  const box = src.match(/<input [^>]*name="terms"[^>]*>/)![0];
  assert.match(box, /type="checkbox"/);
  assert.match(box, /\srequired\s/);
  assert.doesNotMatch(box, /hecked/);
  for (const href of ['/api-terms', '/terms', '/privacy']) assert.ok(src.includes(`href="${href}"`), href);
  // How disputes are settled is in the terms, where it stands out, and not in the box.
  const terms = readFileSync(new URL('../static_pages/terms-of-use.mdx', import.meta.url), 'utf8');
  assert.match(terms, /## 14\. Disputes\n\n> \*\*Please read this section\. It affects your rights\.\*\* .*Leon County, Florida.*class action.*jury trial/);
  assert.match(terms, /state or federal courts in Leon County, Florida/);
  assert.doesNotMatch(src, /Leon County|class action|jury/i);
  assert.match(src, /billed today and every month until you cancel/);
  assert.match(src, /to the end of the billing period you paid for/);
  // The two terms pages follow the sign-up switch per request, so an open checkout never links a 404 built while it
  // was off. The privacy page is public already and stays prebuilt for speed, refreshed within a minute of a view.
  const page = (name: string) => readFileSync(new URL(`../app/(site)/${name}/page.tsx`, import.meta.url), 'utf8');
  for (const name of ['api-terms', 'terms']) assert.match(page(name), /export const dynamic = "force-dynamic";/, name);
  assert.match(page('privacy'), /export const revalidate = 60;/);
  assert.doesNotMatch(page('privacy'), /force-dynamic/);
});

test("billingPost: the owner is the session's, the body only names the plan and the terms", async () => {
  const api = fakeApi(200, { url: 'https://checkout.stripe.com/c/1' });
  const res = await billingPost('checkout', { owner: 'gh:Octo' }, { tier: 'pro', terms_version: TERMS_VERSION, owner: 'gh:victim' }, {
    limited: open,
    env: ENV,
    fetchImpl: api.fetchImpl,
  });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { success: true, url: 'https://checkout.stripe.com/c/1' });
  const [call] = api.calls;
  assert.equal(call.url, 'https://api.example/v1/billing/checkout-session');
  assert.equal((call.init.headers as Record<string, string>)['X-SDV-Owner'], 'gh:octo');
  assert.deepEqual(JSON.parse(String(call.init.body)), { tier: 'pro', terms_version: TERMS_VERSION });

  const portal = fakeApi(200, { url: 'https://billing.stripe.com/p/1' });
  await billingPost('portal', { owner: 'email:a@b.org' }, { tier: 'pro' }, { limited: open, env: ENV, fetchImpl: portal.fetchImpl });
  assert.equal(portal.calls[0].url, 'https://api.example/v1/billing/portal-session');
  assert.equal(portal.calls[0].init.body, undefined);
});

test("billingPost logs the site's own failures (status only) and forwards Retry-After", async () => {
  const lines: string[] = [];
  const log = (l: string) => lines.push(l);
  const session = { owner: 'email:a@b.org' };
  for (const [status, body] of [
    [401, { detail: 'invalid proxy key' }],
    [403, { detail: 'acting for an owner is not enabled' }],
    [404, { detail: 'Not Found' }],
    [500, { detail: 'boom' }],
  ] as const) {
    const res = await billingPost('portal', session, null, { limited: open, env: ENV, fetchImpl: fakeApi(status, body).fetchImpl, log });
    assert.equal(res.status, 503, String(status));
  }
  assert.deepEqual(lines, [401, 403, 404, 500].map((s) => `billing portal: Data API answered ${s}`));
  // a 200 that isn't a Stripe URL is logged too
  await billingPost('portal', session, null, { limited: open, env: ENV, fetchImpl: fakeApi(200, { url: 'https://x.example' }).fetchImpl, log });
  assert.equal(lines.at(-1), 'billing portal: Data API answered 200');
  // no proxy key: logged, 503, nothing sent
  const api = fakeApi(200, {});
  const res = await billingPost('portal', session, null, { limited: open, env: {}, fetchImpl: api.fetchImpl, log });
  assert.ok(res.status === 503 && api.calls.length === 0 && lines.at(-1)?.includes('PROXY_KEY'));
  // a 429 keeps its Retry-After; a 409 is the buyer's, not logged
  const busy = await billingPost('checkout', session, { tier: 'pro', terms_version: TERMS_VERSION }, {
    limited: open,
    env: ENV,
    fetchImpl: fakeApi(429, { detail: 'too many open checkouts' }, { 'Retry-After': '60' }).fetchImpl,
    log,
  });
  assert.ok(busy.status === 429 && busy.headers.get('Retry-After') === '60');
  assert.equal(lines.at(-1), 'billing checkout: Data API answered 429: too many open checkouts');
  const odd = await billingPost('checkout', session, { tier: 'pro', terms_version: TERMS_VERSION }, {
    limited: open,
    env: ENV,
    fetchImpl: fakeApi(429, { detail: 'x' }, { 'Retry-After': 'Fri, 01 Jan 2027 00:00:00 GMT' }).fetchImpl,
    log,
  });
  assert.ok(odd.status === 429 && odd.headers.get('Retry-After') === null);
  const n = lines.length;
  for (const [status, error] of [
    [409, 'already_subscribed'],
    [404, 'no_billing_account'],
  ] as const) {
    const res = await billingPost('checkout', session, { tier: 'pro', terms_version: TERMS_VERSION }, {
      limited: open,
      env: ENV,
      fetchImpl: fakeApi(status, { detail: { error } }).fetchImpl,
      log,
    });
    assert.equal(res.status, status);
  }
  assert.equal(lines.length, n); // the buyer's own refusals aren't logged
});

test('billingPost: {flow: "plan"} opens the plan picker; anything else is the portal home', async () => {
  const session = { owner: 'email:a@b.org' };
  for (const [body, url] of [
    [{ flow: 'plan' }, 'https://api.example/v1/billing/portal-session?flow=plan'],
    [{ flow: 'cancel' }, 'https://api.example/v1/billing/portal-session'],
    [null, 'https://api.example/v1/billing/portal-session'],
  ] as const) {
    const api = fakeApi(200, { url: 'https://billing.stripe.com/p/1' });
    await billingPost('portal', session, body, { limited: open, env: ENV, fetchImpl: api.fetchImpl });
    assert.equal(api.calls[0].url, url);
    assert.equal(api.calls[0].init.body, undefined);
  }
  // checkout never takes the flow
  const api = fakeApi(200, { url: 'https://checkout.stripe.com/c/1' });
  await billingPost('checkout', session, { tier: 'pro', terms_version: TERMS_VERSION, flow: 'plan' }, { limited: open, env: ENV, fetchImpl: api.fetchImpl });
  assert.equal(api.calls[0].url, 'https://api.example/v1/billing/checkout-session');
});

test('the buttons post the plan, or the flow, or nothing; Change plan shows only for a live plan', () => {
  assert.deepEqual(JSON.parse(billingBody('pro')!), { tier: 'pro', terms_version: TERMS_VERSION });
  assert.equal(billingBody(undefined, 'plan'), '{"flow":"plan"}');
  assert.equal(billingBody(), undefined);
  const sub = (over: object) => ({ status: 'active', cancel_at_period_end: false, ends_at: null, ...over });
  assert.deepEqual([sub({}), sub({ status: 'trialing' })].map(canChangePlan), [true, true]);
  for (const status of ['past_due', 'unpaid', 'paused', 'canceled', 'incomplete', '', null]) assert.equal(canChangePlan(sub({ status })), false, String(status));
  // cancelling, or a cancel date set, or not known to renew: Stripe refuses the picker
  assert.equal(canChangePlan(sub({ cancel_at_period_end: true })), false);
  assert.equal(canChangePlan(sub({ ends_at: '2027-01-01T00:00:00+00:00' })), false);
  assert.equal(canChangePlan(sub({ cancel_at_period_end: null })), false);
  assert.equal(canChangePlan(null), false);
});

test('billingPost: the plan-change refusals come through with their status and text', async () => {
  for (const code of ['no_plan_to_change', 'plan_change_unavailable']) {
    const lines: string[] = [];
    const api = fakeApi(409, { detail: { error: code } });
    const res = await billingPost('portal', { owner: 'email:a@b.org' }, { flow: 'plan' }, { limited: open, env: ENV, fetchImpl: api.fetchImpl, log: (l) => lines.push(l) });
    assert.equal(res.status, 409);
    assert.equal(((await res.json()) as { error: string }).error, code);
    assert.deepEqual(lines, []); // the customer's state, not the site's fault: not logged
  }
});

test('billingReply: a plan change the API refuses says why, never "Stripe"', () => {
  const none = billingReply(409, { detail: { error: 'no_plan_to_change' } });
  assert.equal(none.status, 409);
  assert.match((none.body as { message: string }).message, /Reload/);
  assert.deepEqual(billingNext(none.status, none.body, '/account'), { message: (none.body as { message: string }).message });
  const down = billingReply(409, { detail: { error: 'plan_change_unavailable' } });
  assert.match((down.body as { message: string }).message, /Manage billing/);
  assert.doesNotMatch((down.body as { message: string }).message, /try again/i); // retrying never fixes it
  assert.deepEqual(billingNext(down.status, down.body, '/account'), { message: (down.body as { message: string }).message });
});

test('billingNext: Stripe on success, /account on already_subscribed, sign-in on 401', () => {
  const url = 'https://checkout.stripe.com/c/pay/cs_test_1';
  assert.deepEqual(billingNext(200, { success: true, url }, '/pricing'), { go: url });
  // a 200 whose url is not Stripe's never moves the browser
  assert.deepEqual(billingNext(200, { success: true, url: 'https://evil.test/' }, '/pricing'), {
    message: 'Billing is unavailable; try again later.',
  });
  const already = billingReply(409, { detail: { error: 'already_subscribed' } });
  assert.deepEqual(billingNext(already.status, already.body, '/pricing'), { go: '/account' });
  assert.deepEqual(billingNext(401, { success: false, error: 'signed_out' }, '/pricing'), {
    go: '/signin?callbackUrl=%2Fpricing',
  });
});

test('billingNext: 503 (billing not configured, Data API down) is a plain message, never a redirect', () => {
  // sdv-db answers 503 "billing is not configured" while its Stripe env is unset
  const unconfigured = billingReply(503, { detail: 'billing is not configured' });
  assert.equal(unconfigured.status, 503);
  assert.deepEqual(billingNext(unconfigured.status, unconfigured.body, '/pricing'), {
    message: 'Billing is unavailable; try again later.',
  });
  assert.deepEqual(billingNext(null, null, '/pricing'), { message: 'Billing is unavailable; try again later.' });
  assert.deepEqual(billingNext(502, '<html>', '/account'), { message: 'Billing is unavailable; try again later.' });
});

test('billingNext: other refusals show the route message; a 409 for another reason stays on the page', () => {
  const portal = billingReply(404, { detail: { error: 'no_billing_account' } });
  assert.deepEqual(billingNext(portal.status, portal.body, '/account'), { message: "There's no card billing on this account; contact us to change the plan." });
  const busy = billingReply(409, { detail: { error: 'checkout_in_progress' } });
  assert.deepEqual(billingNext(busy.status, busy.body, '/pricing'), {
    message: 'A checkout is already starting; try again in a moment.',
  });
  assert.deepEqual(billingNext(422, {}, '/pricing'), { message: 'Billing is unavailable; try again later.' });
});

test('an email: owner sdv-db never saw prove its address signs in again (sdv-db#330), no retry', () => {
  const out = billingReply(403, { detail: { error: 'address_not_proved' } });
  assert.equal(out.status, 401);
  assert.deepEqual(billingNext(out.status, out.body, '/pricing'), { go: '/signin?callbackUrl=%2Fpricing&error=not_proved' });
});
