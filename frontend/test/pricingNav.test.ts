import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { flagOn, type Viewer } from '../lib/flags.ts';
import { PRICING_TABS, PRODUCT_FLAG, visibleTabs } from '../lib/pricingNav.ts';

// Owner, 2026-12-11 23:25 ET: packs and the kit get their own flag, so the Data API's pricing can launch
// without showing pack prices. Raw flag combinations before the additional membership guard in flagGate.ts:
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
  test(`SDV_FLAG_PRICING=${pricing ?? '<unset>'} SDV_FLAG_PACKS=${packs ?? '<unset>'}`, async () => {
    const env: Record<string, string> = {};
    if (pricing !== undefined) env.SDV_FLAG_PRICING = pricing;
    if (packs !== undefined) env.SDV_FLAG_PACKS = packs;
    const on = (f: Parameters<typeof flagOn>[0]) => flagOn(f, VISITOR, env);
    assert.deepEqual((await visibleTabs(async (f) => on(f))).map((t) => t.href), tabs);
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

// The component has no filtering of its own: it renders exactly what visibleTabs returns for isFlagOn,
// which also enforces the membership guard covered in pricingGate.test.ts.
test('the tabs component renders visibleTabs(isFlagOn) and nothing else', () => {
  const src = readFileSync('components/site/PricingTabs.tsx', 'utf8');
  assert.match(src, /const tabs = await visibleTabs\(isFlagOn\);/);
  assert.match(src, /\{tabs\.map\(/);
  assert.doesNotMatch(src, /PRICING_TABS|href: "|isFlagOn\(|\.filter\(/);
});
