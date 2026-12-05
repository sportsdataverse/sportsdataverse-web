import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The CSP is enforced, and each source below backs a flow that a page-load sweep
// cannot see break (a form submit, a worker fetch). Read the config as text: it
// imports @sentry/nextjs, which the lib tests don't load.
const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');

function directive(name: string): string[] {
  const m = config.match(new RegExp(`["\`]${name} ([^"\`]*)["\`]`));
  assert.ok(m, `${name} not found in next.config.ts`);
  return m[1].split(/\s+/);
}

test('the CSP header is enforcing, not Report-Only', () => {
  assert.match(config, /key: "Content-Security-Policy", value: CSP/);
  assert.doesNotMatch(config, /Content-Security-Policy-Report-Only/);
});

test("next-auth's built-in forms can post to NEXTAUTH_URL (apex) and hop to GitHub", () => {
  const sources = directive('form-action');
  for (const s of ["'self'", 'https://sportsdataverse.org', 'https://github.com']) {
    assert.ok(sources.includes(s), `form-action is missing ${s}`);
  }
});

test('the DuckDB worker can load its bundle and autoload extensions', () => {
  const sources = directive('connect-src');
  for (const s of ['https://cdn.jsdelivr.net', 'https://extensions.duckdb.org']) {
    assert.ok(sources.includes(s), `connect-src is missing ${s}`);
  }
  assert.ok(directive('worker-src').includes('blob:'));
});
