import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import PricingTabs from "@components/site/PricingTabs";
import { isFlagOn } from "@lib/flagGate";
import { PRODUCT_PRICES } from "@lib/packs";
import { audience } from "@lib/flags";
import { PRODUCT_FLAG } from "@lib/pricingNav";
import { PROSE_MEASURE } from "@lib/prose";

/**
 * Product page stubs (SDV launch L6). /products/api is behind the `pricing` flag, the pack and kit
 * pages behind `packs` (lib/flags.ts, lib/pricingNav.ts `PRODUCT_FLAG`).
 * The Data API's prices live in lib/tiers.ts and show on /pricing; the packs'
 * and the kit's live in lib/packs.ts. Never put a price here that the owner
 * hasn't set. No store listing exists yet, so they say "Coming soon" with no
 * buy link. The pack and kit ledes follow the draft pack and AI kit
 * licenses; the owner reviews them before the flag goes public.
 */
const PRODUCTS = {
  api: {
    title: "Data API",
    lede: "Play-by-play, box scores and model outputs from one hosted API with a key.",
    price: null, // the plans on /pricing
  },
  "data-packs": {
    title: "Data packs",
    lede: "Data and model training packs: a season's data with notebooks, guides and scripts, for study, research and your own analysis.",
    price: PRODUCT_PRICES["data-packs"],
  },
  "ai-kit": {
    title: "AI kit",
    lede: "Starter code, scaffolds, prompts and context files for building on the Data API with AI tools.",
    price: PRODUCT_PRICES["ai-kit"],
  },
} as const;

type Slug = keyof typeof PRODUCTS;
type Props = { params: Promise<{ product: string }> };

const find = (slug: string) => (Object.hasOwn(PRODUCTS, slug) ? PRODUCTS[slug as Slug] : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).product;
  const p = find(slug);
  if (!p || !(await isFlagOn(PRODUCT_FLAG[slug as Slug]))) return {};
  // Search engines see it once its own flag is on for everyone (dynamic routes stay out of lib/sitemap.ts).
  return {
    title: p.title,
    description: p.lede,
    ...(audience(PRODUCT_FLAG[slug as Slug]).everyone ? {} : { robots: { index: false } }),
  };
}

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: Props) {
  const slug = (await params).product;
  const p = find(slug);
  if (!p || !(await isFlagOn(PRODUCT_FLAG[slug as Slug]))) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20">
      <PageHeader title={p.title}>{p.lede}</PageHeader>
      <PricingTabs current={`/products/${slug as Slug}`} />
      <p className="mt-6">
        <Link className="underline" href="/data/releases">Open packages and season files</Link> are available without an account.{" "}
        <Link className="underline" href="/data/guide">Compare SportsDataverse with Game on Paper</Link>.
      </p>
      <div className={PROSE_MEASURE}>
        {p.price === null ? (
          <p className="mt-8">
            Paid plans add calls, NBA game reports and the transfer portal; Developer adds season export and Live adds live
            football and basketball play-by-play with a live feed.{" "}
            <Link className="underline" href="/pricing">
              See the plans
            </Link>
            .
          </p>
        ) : (
          <>
            <ul aria-label="Prices" className="mt-8 list-disc space-y-2 pl-5">
              {p.price.lines.map((l) => (
                <li key={l.name}>
                  <strong>{l.name}:</strong> {l.price}
                </li>
              ))}
            </ul>
            <p className="mt-4">{p.price.terms}</p>
            <p className="mt-4">
              <strong>Coming soon.</strong>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
