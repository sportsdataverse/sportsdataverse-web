import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { emailSchema } from '../lib/joinSchema.ts';
import { packageSchema, packageSubmissionSchema } from '../lib/packageSchema.ts';
import { projectSchema } from '../lib/projectSchema.ts';
import { dbStatusSchema, modelRunSchema } from '../lib/platform/schemas.ts';

// Pins the behaviour the zod 3 -> 4 move had to keep: transforms still run before
// the email/url format checks, ISO timestamps from the Python producers still
// parse, and the 400 body keeps the { formErrors, fieldErrors } shape.

test('email is trimmed and lowercased before it is checked', () => {
  assert.equal(emailSchema.parse('  Ann.Lee@Example.ORG '), 'ann.lee@example.org');
  assert.equal(emailSchema.safeParse('ann@').success, false);
  assert.equal(emailSchema.safeParse(`${'a'.repeat(250)}@b.co`).success, false);
});

// z.url() trims on its own in zod 4; the .trim() before it is belt and braces.
test('links come out trimmed; submissions must be real http(s) URLs', () => {
  const pkg = { title: 't', repoType: 'R', sports: 's', content: 'c', sourceHref: '  https://github.com/x/y ' };
  assert.equal(packageSchema.parse(pkg).sourceHref, 'https://github.com/x/y');
  assert.equal(packageSchema.safeParse({ ...pkg, sourceHref: 'github.com/x' }).success, false);
  assert.equal(packageSchema.parse({ ...pkg, docsHref: '' }).docsHref, undefined);
  for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'https://']) {
    const r = packageSubmissionSchema.safeParse({ ...pkg, sourceHref: bad });
    assert.equal(r.success, false, bad);
  }
  const proj = projectSchema.parse({ name: 'n', description: 'd', githubURL: ' https://github.com/x/y ' });
  assert.equal(proj.githubURL, 'https://github.com/x/y');
});

test('run and heartbeat timestamps from Python isoformat() parse; records default to {}', () => {
  const run = modelRunSchema.parse({
    model_id: 'cfb_wp',
    sport: 'cfb',
    params: { k: 32, tag: 'x', on: true },
    metrics: { brier: 0.18 },
    started_at: '2026-12-05T10:00:00.123456+00:00',
    finished_at: '2026-12-05T10:05:00Z',
  });
  assert.deepEqual(run.params, { k: 32, tag: 'x', on: true });
  assert.deepEqual(modelRunSchema.parse({ model_id: 'm', sport: 'nfl' }).metrics, {});
  assert.equal(modelRunSchema.safeParse({ model_id: 'm', sport: 'nfl', metrics: { brier: 'x' } }).success, false);
  assert.equal(dbStatusSchema.safeParse({ ok: true, collected_at: '2026-12-05T10:00:00.5+00:00' }).success, true);
  // zod 4.5+ follows RFC 3339: seconds are required (zod 3 accepted minute precision).
  assert.equal(dbStatusSchema.safeParse({ ok: true, collected_at: '2026-12-05T10:00Z' }).success, false);
  // heartbeat.py emits a date column's freshness as midnight UTC with an offset
  const table = (last_updated: string) =>
    dbStatusSchema.safeParse({ ok: true, collected_at: '2026-12-05T10:00:00Z', datasets: [{ name: 'a', last_updated }] }).success;
  assert.equal(table('2026-01-13T00:00:00+00:00'), true);
  assert.equal(table('2026-01-13T00:00:00'), false);
  assert.equal(table('2026-01-13T00:00Z'), false);
});

test('the 400 error body keeps the { formErrors, fieldErrors } shape', () => {
  const r = projectSchema.safeParse({ name: '', description: 'd', githubURL: 'nope' });
  assert.equal(r.success, false);
  const flat = z.flattenError(r.error!);
  assert.deepEqual(flat.formErrors, []);
  assert.deepEqual(Object.keys(flat.fieldErrors).sort(), ['githubURL', 'name']);
  assert.deepEqual(flat.fieldErrors.githubURL, ['GitHub URL must be a valid URL']);
});
