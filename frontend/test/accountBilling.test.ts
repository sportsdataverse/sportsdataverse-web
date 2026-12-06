import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amountShown, cardLine, cardSentence, loadBilling, money, statusLabel, stripeLink, type Invoice } from '../lib/accountBilling.ts';
import type { OwnerSend } from '../lib/accountKeys.ts';

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const INV: Invoice = { id: 'in_1', number: 'N-1', created: '2026-12-01T00:00:00+00:00', status: 'paid', currency: 'usd', amount_due: 1500, amount_paid: 1500, hosted_invoice_url: 'https://invoice.stripe.com/i/x', invoice_pdf: 'https://pay.stripe.com/invoice/x/pdf' };
const CARD = { type: 'card', brand: 'visa', last4: '4242', exp_month: 3, exp_year: 2030 };

test('billing loads invoices and the card from the owner routes', async () => {
  const calls: string[] = [];
  const send: OwnerSend = async (method, path) => {
    calls.push(`${method} ${path}`);
    return path.endsWith('/invoices') ? reply(200, { invoices: [INV], has_more: true }) : reply(200, { payment_method: CARD });
  };
  assert.deepEqual(await loadBilling(send), { invoices: [INV], more: true, card: CARD });
  assert.deepEqual(calls.sort(), ['GET /v1/me/billing/invoices', 'GET /v1/me/billing/payment-method']);
});

test('a failed part is unknown, the other still shows', async () => {
  const noCard: OwnerSend = async (_m, p) => (p.endsWith('/invoices') ? reply(200, { invoices: [], has_more: false }) : reply(503));
  assert.deepEqual(await loadBilling(noCard), { invoices: [], more: false, card: undefined });
  const noList: OwnerSend = async (_m, p) => (p.endsWith('/invoices') ? reply(502) : reply(200, { payment_method: null }));
  assert.deepEqual(await loadBilling(noList), { invoices: null, more: false, card: null });
  assert.deepEqual(await loadBilling(async () => { throw new Error('down'); }), { invoices: null, more: false, card: undefined });
  assert.deepEqual(await loadBilling(async () => reply(200, 'garbage')), { invoices: null, more: false, card: undefined });
  assert.deepEqual(await loadBilling(async () => new Response('<html>not json', { status: 200 })), { invoices: null, more: false, card: undefined });
});

test('malformed fields never reach the page', async () => {
  const sendWith = (invoices: unknown, payment_method: unknown): OwnerSend => async (_m, p) =>
    p.endsWith('/invoices') ? reply(200, { invoices, has_more: false }) : reply(200, { payment_method });
  const noCurrency = { ...INV, id: 'in_2', currency: undefined };
  const badAmount = { ...INV, id: 'in_3', amount_paid: 'lots', number: 7 };
  const got = await loadBilling(sendWith([null, 'x', noCurrency, badAmount, INV], {}));
  assert.deepEqual(got.invoices?.map((i) => i.id), ['in_3', 'in_1']); // the unusable ones dropped
  assert.equal(got.invoices?.[0].amount_paid, null);
  assert.equal(amountShown(got.invoices![0]), '—'); // unknown, never $0.00
  assert.equal(got.invoices?.[0].number, null);
  assert.equal(got.card, undefined); // {} is not a card: unknown, not a crash
  assert.equal((await loadBilling(sendWith([], 'pm_123'))).card, undefined);
  assert.deepEqual((await loadBilling(sendWith([], { type: 'card', brand: 5, last4: '1' }))).card, { type: 'card', brand: null, last4: '1', exp_month: null, exp_year: null });
  assert.equal(cardLine({ type: 'card', brand: null, last4: '1', exp_month: null, exp_year: null }), 'Card ending 1');
});

test('the card line names the brand, last four and expiry', () => {
  assert.equal(cardLine(CARD), 'Visa ending 4242, expires 03/2030');
  assert.equal(cardLine({ ...CARD, brand: 'amex', exp_month: null }), 'American Express ending 4242');
  assert.equal(cardLine({ type: 'us_bank_account', brand: 'STRIPE TEST BANK', last4: '6789', exp_month: null, exp_year: null }), 'STRIPE TEST BANK ending 6789');
  assert.equal(cardLine({ type: 'link', brand: null, last4: null, exp_month: null, exp_year: null }), 'Link');
  assert.equal(cardLine({ type: 'sepa_debit', brand: null, last4: '3000', exp_month: null, exp_year: null }), 'SEPA Direct Debit ending 3000');
  assert.equal(cardLine({ ...CARD, brand: 'constructor' }), 'constructor ending 4242, expires 03/2030');
  assert.equal(cardLine(null), null);
});

test('money and links', () => {
  assert.equal(money(1500, 'usd'), '$15.00');
  assert.equal(money(0, 'usd'), '$0.00');
  assert.equal(money(500, 'zzz1'), '5.00 ZZZ1');
  assert.equal(stripeLink(INV.invoice_pdf), INV.invoice_pdf);
  assert.equal(stripeLink('https://evil.example/stripe.com'), null);
  assert.equal(stripeLink('javascript:alert(1)'), null);
  assert.equal(stripeLink(null), null);
});

test('every row unusable is unknown, not "no invoices"', async () => {
  const send: OwnerSend = async (_m, p) => (p.endsWith('/invoices') ? reply(200, { invoices: [{ id: 'in_x', created: '' }], has_more: true }) : reply(200, { payment_method: null }));
  const got = await loadBilling(send);
  assert.equal(got.invoices, null);
  assert.equal(got.more, true);
  assert.deepEqual((await loadBilling(async () => reply(200, { invoices: [], has_more: 1 }))).more, false); // only true counts
});

test('the row and card sentences say what is true', () => {
  assert.equal(amountShown({ ...INV, status: 'paid', amount_paid: 1500, amount_due: 9900 }), '$15.00');
  assert.equal(amountShown({ ...INV, status: 'open', amount_paid: 0, amount_due: 1500 }), '$15.00');
  assert.equal(amountShown({ ...INV, status: 'open', amount_paid: 1500, amount_due: 300 }), '$3.00');
  assert.equal(statusLabel('open'), 'Due');
  assert.equal(statusLabel('uncollectible'), 'Unpaid');
  assert.equal(statusLabel('something_new'), 'something_new');
  for (const odd of ['__proto__', 'constructor', 'toString']) assert.equal(statusLabel(odd), odd);
  assert.equal(statusLabel(null), '—');
  assert.equal(cardSentence(CARD, true), 'Charged to Visa ending 4242, expires 03/2030. Change it in billing.');
  assert.equal(cardSentence(CARD, false), 'Card on file: Visa ending 4242, expires 03/2030.'); // an ended plan charges nothing
  assert.equal(cardSentence(null, true), 'No card on file.');
  assert.equal(cardSentence(undefined, true), "Your card can't be shown right now."); // a failed read is never "none"
});
