import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCsp } from '../lib/csp.ts';

// The CSP is enforced, and the sources below back flows a page-load sweep cannot see
// break (a form submit, a worker fetch). Checks the exact string the header sends.

function parse(csp: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const part of csp.split('; ')) {
    const [name, ...sources] = part.trim().split(/\s+/);
    assert.ok(!out.has(name), `${name} appears twice (the browser keeps only the first)`);
    out.set(name, sources);
  }
  return out;
}

test('next.config.ts sends the policy as an enforcing header', () => {
  const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
  // line-anchored, so a commented-out header does not count
  assert.match(config, /^\s*\{ key: "Content-Security-Policy", value: CSP \},/m);
  assert.match(config, /^const CSP = buildCsp\(SENTRY_ORIGIN\);/m);
  assert.doesNotMatch(config, /Content-Security-Policy-Report-Only/);
});

test('every directive is well formed and appears once', () => {
  const d = parse(buildCsp(null));
  assert.ok(d.size >= 10);
  for (const [name, sources] of d) {
    assert.match(name, /^[a-z-]+$/, `bad directive name ${name}`);
    assert.ok(sources.length > 0, `${name} has no sources`);
  }
});

test("next-auth's built-in forms can post to NEXTAUTH_URL (apex) and hop to GitHub", () => {
  const formAction = parse(buildCsp(null)).get('form-action') ?? [];
  for (const s of ["'self'", 'https://sportsdataverse.org', 'https://github.com']) {
    assert.ok(formAction.includes(s), `form-action is missing ${s}`);
  }
});

test('the DuckDB worker can load its bundle and autoload extensions', () => {
  const d = parse(buildCsp(null));
  for (const s of ['https://cdn.jsdelivr.net', 'https://extensions.duckdb.org']) {
    assert.ok(d.get('connect-src')?.includes(s), `connect-src is missing ${s}`);
  }
  assert.ok(d.get('script-src')?.includes('https://cdn.jsdelivr.net'));
  assert.ok(d.get('worker-src')?.includes('blob:'));
});

test('the Sentry ingest origin joins connect-src only when a DSN is set', () => {
  const sentry = 'https://o1.ingest.us.sentry.io';
  assert.ok(parse(buildCsp(sentry)).get('connect-src')?.includes(sentry));
  assert.ok(!buildCsp(null).includes('sentry.io'));
});
