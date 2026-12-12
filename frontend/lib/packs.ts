/**
 * Prices for the data packs and the AI kit, as /products shows them: the one copy of these numbers in
 * sdv-web (the Data API's live in lib/tiers.ts).
 *
 * Source of truth: ClaudeCowork `specs/2026-12-05-pack-terms-proposal.md` and
 * `specs/2026-12-05-ai-kit-offer-proposal.md`, where the owner decided them on 2026-12-05. The owner chose
 * to show them on the flagged pages on 2026-12-11 (22:45 ET). The Organization license and the 14-day
 * refund are Pack License terms, so they show on the packs only: the AI Kit License already allows
 * commercial use, and kit sales are final (owner, 2026-12-11 23:25 ET: "No refunds on the kit").
 * They sell on Gumroad, where no listing exists yet, so the page says "Coming soon" and links nowhere.
 * test/packs.test.ts pins them.
 */

export type PriceLine = { name: string; price: string };
export type ProductPrices = { lines: readonly PriceLine[]; terms: string };

export const PRODUCT_PRICES = {
  "data-packs": {
    lines: [
      // The spec requires saying what core leaves out: notebooks 03, 05, 06 and 07 need the full edition.
      { name: "March Madness Data Pack 2027", price: "$29 core (no play-by-play or shots), $49 full; core to full upgrade $20" },
      { name: "College basketball model packs (in-game win probability, pregame)", price: "$39 each; both plus the full Data Pack $89" },
      { name: "Football EP/WP model pack (college and NFL, August 2027)", price: "$59, with weekly refreshes through one regular season" },
    ],
    terms: "Organization license (commercial use in your organization): list price plus $100. Full refund on request within 14 days.",
  },
  "ai-kit": {
    // LEGAL-REVIEW: "no refunds" against consumer refund rules (EU, some US states) before the flag goes public.
    lines: [
      { name: "Launchpad", price: "$19" },
      { name: "Builder (Launchpad, the MCP server and the context files)", price: "$49" },
    ],
    terms: "All kit sales are final: no refunds. Email support, answered within 3 business days, and 12 months of updates.",
  },
} as const satisfies Record<string, ProductPrices>;
