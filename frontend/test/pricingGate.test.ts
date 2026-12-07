import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// L6 ships dark: the live site deploys on merge, so every page behind the
// `pricing` flag must 404 until SDV_FLAG_PRICING turns it on. This reads the
// sources, as lib/sitemap.ts does, so dropping a guard fails here.

const SITE = 'app/(site)';
const read = (f: string) => readFileSync(f, 'utf8');

function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? pages(join(dir, d.name)) : d.name === 'page.tsx' ? [join(dir, d.name)] : []
  );
}

test('every page under /products and /pricing/compare 404s with the flag off', () => {
  const gated = [...pages(join(SITE, 'products')), ...pages(join(SITE, 'pricing', 'compare'))];
  assert.ok(gated.length >= 2);
  for (const f of gated) {
    const src = read(f);
    assert.match(src, /if \(!p \|\| !\(await isFlagOn\("pricing"\)\)\) notFound\(\);|if \(!\(await isFlagOn\("pricing"\)\)\) notFound\(\);/, f);
    assert.match(src, /robots:\s*\{[^}]*index:\s*false/, `${f} is noindex in preview`);
  }
});

test('public /pricing shows the tabs only when the flag is on', () => {
  const src = read(join(SITE, 'pricing', 'page.tsx'));
  assert.match(src, /const tabs = await isFlagOn\("pricing"\);/);
  assert.match(src, /\{tabs \? <PricingTabs current="\/pricing" \/> : null\}/);
  assert.equal(src.match(/<PricingTabs/g)?.length, 1);
});

test('every product tab has a product page entry', () => {
  const tabs = read('components/site/PricingTabs.tsx');
  const products = read(join(SITE, 'products', '[product]', 'page.tsx'));
  const slugs = [...tabs.matchAll(/href: "\/products\/([a-z-]+)"/g)].map((m) => m[1]);
  assert.ok(slugs.length >= 3);
  for (const s of slugs) assert.match(products, new RegExp(`(^|\\s)"?${s}"?: \\{`, 'm'), s);
});
