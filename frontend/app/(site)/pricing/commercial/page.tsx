import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import { commercialReview, useCases } from "@lib/commercialReview";
import { platformSession } from "@lib/platform/auth";
import { NOT_SOLD, TIERS } from "@lib/tiers";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function CommercialPage() {
  if (!commercialReview(await platformSession())) notFound();
  const enterprise = TIERS.commercial;
  return (
    <article className="mx-auto max-w-4xl px-4 pb-20">
      <PageHeader title="Commercial API use">
        Staff draft · Pending legal review. This summary grants no rights.
      </PageHeader>
      <section aria-labelledby="commercial-plan" className="my-8 border-l-4 border-primary pl-5">
        <h2 id="commercial-plan" className="font-display text-2xl font-semibold">{enterprise.label} · Internal business use</h2>
        <p className="mt-2">From ${enterprise.priceUsd} per month. A written order form sets the people authorized to use the key,
          request limits, service level, invoicing and named contact.</p>
      </section>
      <h2 className="font-display text-2xl font-semibold">How will you use the data?</h2>
      <dl className="mt-3 divide-y divide-border">
        {useCases.map(([label, detail]) => (
          <div key={label} className="grid gap-2 py-4 md:grid-cols-[14rem_1fr]">
            <dt className="font-semibold">{label}</dt>
            <dd className="text-muted-foreground">{detail}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-8 font-display text-2xl font-semibold">Examples excluded from every plan</h2>
      <ul className="my-4 list-disc space-y-2 pl-5">{NOT_SOLD.map(item => <li key={item}>{item}</li>)}</ul>
      <Link href="/pricing" className="inline-flex min-h-11 items-center underline">Compare API plans</Link>
    </article>
  );
}
