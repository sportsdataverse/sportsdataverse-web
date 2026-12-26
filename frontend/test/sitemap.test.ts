import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import generateSitemap from '../lib/sitemap.ts';

const paths = async () =>
  [...(await generateSitemap()).matchAll(/<loc>https:\/\/www\.sportsdataverse\.org([^<]*)<\/loc>/g)].map((m) => m[1]);

// ACC-2026-0161: at launch SDV_FLAG_API_DOCS=on is the only switch. The page drops its noindex on
// the same `audience("api_docs").everyone`, so it is never listed while noindexed.
test('/api-docs is in the sitemap only while its flag is on for everyone', async () => {
  const before = process.env.SDV_FLAG_API_DOCS;
  try {
    for (const [value, expected] of [[undefined, false], ['off', false], ['admin', false], ['member,pro', false], ['on', true]] as const) {
      if (value === undefined) delete process.env.SDV_FLAG_API_DOCS;
      else process.env.SDV_FLAG_API_DOCS = value;
      assert.equal((await paths()).includes('/api-docs'), expected, String(value));
    }
  } finally {
    if (before === undefined) delete process.env.SDV_FLAG_API_DOCS;
    else process.env.SDV_FLAG_API_DOCS = before;
  }
});

// SDV_FLAG_PRICING=on is the plans' launch switch: the pages drop their noindex on the same
// `audience("pricing").everyone`, so they are never listed while noindexed or members-only.
test('the plans pages are in the sitemap only while their flag is on for everyone', async () => {
  const before = process.env.SDV_FLAG_PRICING;
  try {
    for (const [value, expected] of [[undefined, false], ['off', false], ['admin', false], ['member,pro', false], ['on,off', false], ['on', true]] as const) {
      if (value === undefined) delete process.env.SDV_FLAG_PRICING;
      else process.env.SDV_FLAG_PRICING = value;
      const listed = await paths();
      for (const p of ['/pricing', '/pricing/compare']) assert.equal(listed.includes(p), expected, `${p} at ${value}`);
      assert.ok(!listed.some((p) => p.startsWith('/products')), 'product pages are never listed');
    }
  } finally {
    if (before === undefined) delete process.env.SDV_FLAG_PRICING;
    else process.env.SDV_FLAG_PRICING = before;
  }
});

test('noindex pages stay out, and public pages and posts stay in', async () => {
  const listed = await paths();
  // the plans pages follow SDV_FLAG_PRICING, which the test above covers in every state
  for (const p of ['/account', '/signup']) assert.ok(!listed.includes(p), p);
  for (const p of ['', '/packages', '/stats', '/blog/intro-to-hoopR', '/snippets/baseballr-statcast-exit-velocity']) assert.ok(listed.includes(p), p);
});

test('/api-docs is linked from the pages customers use, behind its flag', () => {
  // /pricing streams its link: a plan audience asks sdv-db for the tier, and the plans don't wait for it
  const pricing = readFileSync('app/(site)/pricing/page.tsx', 'utf8');
  assert.match(pricing, /async function DocsLink\(\) \{\s*if \(!\(await isFlagOn\("api_docs"\)\)\) return null;[\s\S]*?href="\/api-docs"/);
  assert.match(pricing, /<Suspense fallback=\{null\}>\s*<DocsLink \/>\s*<\/Suspense>/);
  assert.doesNotMatch(pricing.slice(pricing.indexOf('export default')), /api_docs/);
  const account = readFileSync('app/(site)/account/page.tsx', 'utf8');
  assert.match(account, /\{docs \? \([\s\S]*?href="\/api-docs"/);
  // /account has the session and the plan already: it must not read them a second time for a link
  assert.match(account, /const docs = flagOn\("api_docs", \{ isOrgMember: session\.isOrgMember, role: session\.role, plan: "usage" in got \? got\.usage\.tier : \(got\.tier \?\? null\) \}\)/);
  assert.doesNotMatch(account, /flagGate/);
  assert.match(readFileSync('components/site/SiteFooter.tsx', 'utf8'), /audience\("api_docs"\)\.everyone \? \[\{ href: "\/api-docs"/);
});
