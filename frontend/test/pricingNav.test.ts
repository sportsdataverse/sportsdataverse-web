import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flagOn, type Viewer } from '../lib/flags.ts';
import { PRICING_TABS, PRODUCT_FLAG, visibleTabs } from '../lib/pricingNav.ts';

// Owner, 2026-12-11 23:25 ET: packs and the kit get their own flag, so the Data API's pricing can launch
// without showing pack prices. Every combination of the two flags, for a signed-out visitor:
// which /pricing tabs show and which /products pages render.
const VISITOR: Viewer = {};
const API_TABS = ['/pricing', '/pricing/compare', '/products/api'];
const PACK_TABS = ['/products/data-packs', '/products/ai-kit'];

const CASES: [pricing: string | undefined, packs: string | undefined, tabs: string[], products: string[]][] = [
  [undefined, undefined, [], []],
  ['on', undefined, API_TABS, ['api']],
  [undefined, 'on', PACK_TABS, ['data-packs', 'ai-kit']],
  ['on', 'on', [...API_TABS, ...PACK_TABS], ['api', 'data-packs', 'ai-kit']],
  ['on', 'off', API_TABS, ['api']],
  ['off', 'on', PACK_TABS, ['data-packs', 'ai-kit']],
];

for (const [pricing, packs, tabs, products] of CASES) {
  test(`SDV_FLAG_PRICING=${pricing ?? '<unset>'} SDV_FLAG_PACKS=${packs ?? '<unset>'}`, () => {
    const env: Record<string, string> = {};
    if (pricing !== undefined) env.SDV_FLAG_PRICING = pricing;
    if (packs !== undefined) env.SDV_FLAG_PACKS = packs;
    const on = (f: Parameters<typeof flagOn>[0]) => flagOn(f, VISITOR, env);
    assert.deepEqual(visibleTabs(on).map((t) => t.href), tabs);
    assert.deepEqual(Object.entries(PRODUCT_FLAG).filter(([, f]) => on(f)).map(([s]) => s), products);
  });
}

test('each product tab and its page check the same flag', () => {
  for (const t of PRICING_TABS) {
    const slug = t.href.match(/^\/products\/(.+)$/)?.[1];
    if (slug) assert.equal(PRODUCT_FLAG[slug as keyof typeof PRODUCT_FLAG], t.flag, slug);
  }
  assert.deepEqual(
    PRICING_TABS.filter((t) => t.href.startsWith('/products/')).map((t) => t.href.slice('/products/'.length)).sort(),
    Object.keys(PRODUCT_FLAG).sort()
  );
});

test('the tabs render only the visible ones', () => {
  const src = readFileSync('components/site/PricingTabs.tsx', 'utf8');
  assert.match(src, /visibleTabs\(/);
  // The flags it reads come from the tabs, so a tab can't name a flag nobody checks.
  assert.match(src, /PRICING_TABS\.map\(async \(t\) => \[t\.flag, await isFlagOn\(t\.flag\)\]/);
  assert.doesNotMatch(src, /href: "|isFlagOn\("/);
});
