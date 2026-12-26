import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// L6 ships dark: the live site deploys on merge, so every gated page must 404
// until its flag turns it on: SDV_FLAG_PRICING for the Data API's pages,
// SDV_FLAG_PACKS for the pack and kit pages (lib/pricingNav.ts PRODUCT_FLAG;
// test/pricingNav.test.ts covers the flag combinations). This reads the
// sources, as lib/sitemap.ts does, so dropping a guard fails here.

const SITE = 'app/(site)';
const read = (f: string) => readFileSync(f, 'utf8');

function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? pages(join(dir, d.name)) : d.name === 'page.tsx' ? [join(dir, d.name)] : []
  );
}

test('every page under /products and /pricing/compare 404s with its flag off', () => {
  const gated = [...pages(join(SITE, 'products')), ...pages(join(SITE, 'pricing', 'compare'))];
  assert.ok(gated.length >= 2);
  for (const f of gated) {
    const src = read(f);
    assert.match(
      src,
      /if \(!p \|\| !\(await isFlagOn\(PRODUCT_FLAG\[slug as Slug\]\)\)\) notFound\(\);|if \(!\(await isFlagOn\("pricing"\)\)\) notFound\(\);/,
      f
    );
    // noindex until the page's own flag is on for everyone, and never dropped on any other condition
    assert.match(
      src,
      /\.\.\.\(audience\((PRODUCT_FLAG\[slug as Slug\]|"pricing")\)\.everyone \? \{\} : \{ robots: \{ index: false \} \}\)/,
      `${f} is noindex in preview`
    );
  }
});

test('the product page gates its metadata on the same per-product flag', () => {
  const src = read(join(SITE, 'products', '[product]', 'page.tsx'));
  assert.match(src, /if \(!p \|\| !\(await isFlagOn\(PRODUCT_FLAG\[slug as Slug\]\)\)\) return \{\};/);
  assert.doesNotMatch(src, /isFlagOn\("pricing"\)/);
});

test('only the gated product page reads the pack prices', () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
      d.isDirectory() ? sources(join(dir, d.name)) : /\.(ts|tsx|mdx)$/.test(d.name) ? [join(dir, d.name)] : []
    );
  const readers = ['app', 'components', 'lib', 'layout', 'static_pages', 'posts']
    .flatMap(sources)
    .filter((f) => /from ["'][^"']*\/packs(\.ts)?["']|PRODUCT_PRICES/.test(read(f)));
  assert.deepEqual(readers, [join(SITE, 'products', '[product]', 'page.tsx'), join('lib', 'packs.ts')]);
});

const EVERYONE = 'audience\\("pricing"\\)\\.everyone';

test('/pricing is members-only, metadata included, until the flag is on for everyone', () => {
  const src = read(join(SITE, 'pricing', 'page.tsx'));
  assert.match(src, new RegExp(`const canSeePlans = async \\(\\) => ${EVERYONE} \\|\\| \\(await platformSession\\(\\)\\)\\?\\.isOrgMember === true;`));
  assert.match(src, /generateMetadata\(\): Promise<Metadata> \{\s+if \(!\(await canSeePlans\(\)\)\) return \{\};/);
  assert.match(src, /export default async function PricingPage\(\) \{\s+if \(!\(await canSeePlans\(\)\)\) notFound\(\);/);
  assert.match(src, new RegExp(`\\.\\.\\.\\(${EVERYONE} \\? \\{\\} : \\{ robots: \\{ index: false \\} \\}\\)`));
  assert.match(read('lib/flagGate.ts'), new RegExp(`if \\(name === "pricing" && !${EVERYONE} && !\\(await requireOrgMember\\(\\)\\)\\) return false;`));
  assert.match(src, /const tabs = await isFlagOn\("pricing"\);/);
  assert.match(src, /\{tabs \? <PricingTabs current="\/pricing" \/> : null\}/);
  assert.equal(src.match(/<PricingTabs/g)?.length, 1);
});

test('every link to /pricing follows the same launch switch', () => {
  // the nav is a client component: the server passes the switch, and only members see the link before it
  assert.match(read('components/site/SiteNav.tsx'), /const links = pricing \|\| session\?\.isOrgMember \? \[\.\.\.LINKS, \{ href: "\/pricing"/);
  for (const f of ['app/(site)/layout.tsx', 'app/not-found.tsx']) assert.match(read(f), new RegExp(`<SiteNav pricing=\\{${EVERYONE}\\} />`), f);
  assert.match(read('components/site/SiteFooter.tsx'), new RegExp(`\\.\\.\\.\\(${EVERYONE} \\? \\[\\{ href: "/pricing"`));
  assert.match(read('app/(site)/account/page.tsx'), new RegExp(`showPlans=\\{${EVERYONE} \\|\\| !!session\\.isOrgMember\\}`));
});

test('every product tab has a product page entry', () => {
  const tabs = read('lib/pricingNav.ts');
  const products = read(join(SITE, 'products', '[product]', 'page.tsx'));
  const slugs = [...tabs.matchAll(/href: "\/products\/([a-z-]+)"/g)].map((m) => m[1]);
  assert.ok(slugs.length >= 3);
  for (const s of slugs) assert.match(products, new RegExp(`(^|\\s)"?${s}"?: \\{`, 'm'), s);
});
