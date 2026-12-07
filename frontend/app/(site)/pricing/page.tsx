import type { Metadata } from "next";
import Link from "next/link";
import { Check } from "lucide-react";
import PageHeader from "@components/site/PageHeader";
import BillingButton from "@components/site/BillingButton";
import PricingTabs from "@components/site/PricingTabs";
import { Button } from "@components/ui/button";
import { CONTACT_EMAIL } from "@content/links";
import { signupEnabled } from "@lib/accountApi";
import { billingOwner } from "@lib/billing";
import { isFlagOn } from "@lib/flagGate";
import { platformSession } from "@lib/platform/auth";
import { PROSE_MEASURE } from "@lib/prose";
import { CHECKOUT_TIERS, NOT_SOLD, PRICING_CARDS, TIERS, fmtCalls, type Tier } from "@lib/tiers";

export const metadata: Metadata = {
  title: "Pricing",
  description: `SportsDataverse Data API plans: free, ${CHECKOUT_TIERS.map((n) => `$${TIERS[n].priceUsd}`).join(", ")} a month, and commercial licences. The packages and open data stay free.`,
};

// reads the signup switch and the session at request time, not at build
export const dynamic = "force-dynamic";

function features(t: Tier): string[] {
  // Commercial's limits are a floor; the contract sets the real ones
  const from = t.priceFrom ? "From " : "";
  return [
    `${from}${fmtCalls(t.monthlyCalls)} calls a month`,
    `${from}${fmtCalls(t.perMinute)} requests a minute`,
    ...(t.maxRows ? [`Up to ${fmtCalls(t.maxRows)} rows a request`] : []),
    "Historical play-by-play, box scores and models",
    ...(t.live ? ["Live play-by-play (college football and NFL)"] : []),
    ...(t.bulkExport ? ["Whole-season Parquet and CSV export"] : []),
    ...(t.keys > 1 ? [`${t.keys} API keys on one account`] : []),
    ...(t.redistribution ? ["Licence to redistribute the data in your product"] : []),
  ];
}

function Action({ t, signup, signedIn }: { t: Tier; signup: boolean; signedIn: boolean }) {
  if (t.name === "commercial") {
    return (
      <Button asChild variant="outline" className="w-full">
        <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("SportsDataverse commercial licence")}`}>Contact us</a>
      </Button>
    );
  }
  if (!CHECKOUT_TIERS.includes(t.name)) {
    return signup ? (
      <Button asChild variant="outline" className="w-full">
        <Link href="/signup">Create a free account</Link>
      </Button>
    ) : (
      <Button variant="outline" className="w-full cursor-not-allowed opacity-50" aria-disabled="true">
        Sign-up opens soon
      </Button>
    );
  }
  if (!signup) {
    return (
      <Button className="w-full cursor-not-allowed opacity-50" aria-disabled="true">
        Checkout opens soon
      </Button>
    );
  }
  if (!signedIn) {
    return (
      <Button asChild className="w-full">
        <Link href="/signin?callbackUrl=%2Fpricing">Sign in to choose {t.label}</Link>
      </Button>
    );
  }
  return (
    <BillingButton tier={t.name} from="/pricing" className="w-full">
      Choose {t.label}
    </BillingButton>
  );
}

export default async function PricingPage() {
  const signup = signupEnabled();
  const signedIn = signup && billingOwner(await platformSession()) !== null;
  // off: this page is what it was before the flag, with no tabs
  const tabs = await isFlagOn("pricing");
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20">
      <PageHeader title="Pricing">
        The packages and the open data releases stay free. These plans are for the hosted Data API. Plus, Pro and Team
        are billed monthly{signup ? " through Stripe" : "; checkout opens soon"}.
      </PageHeader>
      {tabs ? <PricingTabs current="/pricing" /> : null}

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {PRICING_CARDS.map((name) => {
          const t = TIERS[name];
          return (
            <section key={t.name} className="flex flex-col rounded-lg border border-border bg-card p-5">
              <h2 className="font-display text-xl font-semibold uppercase tracking-wide">{t.label}</h2>
              <p className="mt-3">
                {t.priceFrom ? <span className="text-sm text-muted-foreground">from </span> : null}
                <span className="font-display text-4xl font-bold">${t.priceUsd}</span>
                <span className="text-sm text-muted-foreground"> /month</span>
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {features(t).map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              {t.name === "free" ? (
                <p className="mt-4 text-xs text-muted-foreground">
                  Sign up with a .edu or .ac.uk email for Academic: {fmtCalls(TIERS.academic.monthlyCalls)} calls a month, free.
                </p>
              ) : null}
              <div className="mt-5">
                <Action t={t} signup={signup} signedIn={signedIn} />
              </div>
            </section>
          );
        })}
      </div>

      <section className="mt-14">
        <h2 className="font-display text-2xl font-semibold uppercase tracking-wide">Not in any plan</h2>
        <div className={PROSE_MEASURE}>
          <p className="mt-3 text-muted-foreground">
            We can&apos;t resell some data we use, so no plan includes it, commercial or not. The API returns 403 for:
          </p>
          <ul className="mt-3 list-disc space-y-1 pl-5">
            {NOT_SOLD.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
