import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deletePost, exportGet } from '../lib/accountData.ts';
import { rateLimited } from '../lib/routeLimit.ts';
import { audience } from '../lib/flags.ts';

test('operational warnings retain the operation without provider details or user input', async (t) => {
  const warnings: unknown[][] = [];
  t.mock.method(console, 'warn', (...args: unknown[]) => { warnings.push(args); });
  const email = 'example@example.org';
  const fail = async (): Promise<never> => { throw new Error('provider request for ' + email); };
  const deps = { enabled: true, owner: async () => 'email:' + email, limited: async () => null, send: fail };
  const req = new Request('https://example.org/delete', {
    method: 'POST', body: JSON.stringify({ confirm_email: email }),
  });
  for (const res of [await exportGet(deps), await deletePost(req, deps)]) {
    assert.equal(res.status, 503);
    assert.equal((await res.text()).includes(email), false);
  }
  assert.equal(await rateLimited(email, { limit: 1, windowSec: 60 }, fail), null);
  assert.equal(audience('pricing', { SDV_FLAG_PRICING: email + ',invalid' }).everyone, false);
  assert.deepEqual(warnings, [
    ['account export failed'],
    ['account delete failed'],
    ['rate limiter unavailable'],
    ['SDV_FLAG_PRICING: ignoring unknown token'],
  ]);
});
