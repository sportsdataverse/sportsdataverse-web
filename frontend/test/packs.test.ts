import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRODUCT_PRICES } from '../lib/packs.ts';

// The owner's decisions of 2026-12-05 (ClaudeCowork specs/2026-12-05-pack-terms-proposal.md and
// -ai-kit-offer-proposal.md): March Madness $29 core / $49 full / $20 upgrade, CBB model packs $39 each or
// $89 with the full Data Pack, football EP/WP $59, Launchpad $19, Builder $49, Organization = list + $100
// (packs only), 14-day refunds on packs. Shown on the flagged pages since 2026-12-11; no refunds on the kit
// (owner, 2026-12-11 23:25 ET).
test('the pack and kit prices are the decided ones', () => {
  assert.deepEqual(PRODUCT_PRICES['data-packs'].lines, [
    { name: 'March Madness Data Pack 2027', price: '$29 core (no play-by-play or shots), $49 full; core to full upgrade $20' },
    { name: 'College basketball model packs (in-game win probability, pregame)', price: '$39 each; both plus the full Data Pack $89' },
    { name: 'Football EP/WP model pack (college and NFL, August 2027)', price: '$59, with weekly refreshes through one regular season' },
  ]);
  assert.deepEqual(PRODUCT_PRICES['ai-kit'].lines, [
    { name: 'Launchpad', price: '$19' },
    { name: 'Builder (Launchpad, the MCP server and the context files)', price: '$49' },
  ]);
  assert.equal(
    PRODUCT_PRICES['data-packs'].terms,
    'Organization license (commercial use in your organization): list price plus $100. Full refund on request within 14 days.'
  );
  assert.equal(
    PRODUCT_PRICES['ai-kit'].terms,
    'All kit sales are final: no refunds. Email support, answered within 3 business days, and 12 months of updates.'
  );
});

// Reads the source, as pricingGate.test.ts does: the repo has no page render harness.
test('the product page renders the prices from lib/packs.ts and has no buy link yet', () => {
  const src = readFileSync('app/(site)/products/[product]/page.tsx', 'utf8');
  assert.doesNotMatch(src, /TBD|gumroad/i);
  // Only these informational links are published until a store listing exists.
  assert.deepEqual([...src.matchAll(/href=(?:"([^"]*)")?/g)].map(match => match[1]).sort(),
    ["/data/guide", "/data/releases", "/pricing"]);
  assert.match(src, /href="\/pricing"/);
  assert.match(src, /price: PRODUCT_PRICES\["data-packs"\]/);
  assert.match(src, /price: PRODUCT_PRICES\["ai-kit"\]/);
  assert.match(src, /\{l\.name\}:<\/strong> \{l\.price\}/);
  assert.match(src, /\{p\.price\.terms\}/);
  assert.match(src, /Coming soon\./);
});
