import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import PricingTabs from "@components/site/PricingTabs";
import { isFlagOn } from "@lib/flagGate";
import { PROSE_MEASURE } from "@lib/prose";

/**
 * Product page stubs (SDV launch L6), behind the `pricing` flag (lib/flags.ts).
 * The Data API's prices live in lib/tiers.ts and show on /pricing; packs and the
 * kit have none yet, so they say TBD. Never put a price here that the owner
 * hasn't set. The pack and kit ledes follow the draft pack and AI kit
 * licences; the owner reviews them before the flag goes public.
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
    price: "TBD",
  },
  "ai-kit": {
    title: "AI kit",
    lede: "Starter code, scaffolds, prompts and context files for building on the Data API with AI tools.",
    price: "TBD",
  },
} as const;

type Slug = keyof typeof PRODUCTS;
type Props = { params: Promise<{ product: string }> };

const find = (slug: string) => (Object.hasOwn(PRODUCTS, slug) ? PRODUCTS[slug as Slug] : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = find((await params).product);
  if (!p || !(await isFlagOn("pricing"))) return {};
  // Preview until launch; dynamic routes stay out of lib/sitemap.ts anyway. Drop it when the flag goes public.
  return { title: p.title, robots: { index: false } };
}

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: Props) {
  const slug = (await params).product;
  const p = find(slug);
  if (!p || !(await isFlagOn("pricing"))) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20">
      <PageHeader title={p.title}>{p.lede}</PageHeader>
      <PricingTabs current={`/products/${slug as Slug}`} />
      <div className={PROSE_MEASURE}>
        <p className="mt-8">
          {p.price === null ? (
            <>
              Paid plans add calls, NBA game reports and the transfer portal; Developer adds season export and Live adds live
              play-by-play.{" "}
              <Link className="underline" href="/pricing">
                See the plans
              </Link>
              .
            </>
          ) : (
            <>
              <strong>Price:</strong> {p.price}. Coming soon.
            </>
          )}
        </p>
      </div>
    </div>
  );
}
