import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Check } from "lucide-react";
import PageHeader from "@components/site/PageHeader";
import BillingButton from "@components/site/BillingButton";
import PricingTabs from "@components/site/PricingTabs";
import { Button } from "@components/ui/button";
import { CONTACT_EMAIL } from "@content/links";
import { billingOwner, checkoutEnabled } from "@lib/billing";
import { isFlagOn } from "@lib/flagGate";
import { audience } from "@lib/flags";
import { platformSession } from "@lib/platform/auth";
import { commercialReview } from "@lib/commercialReview";
import { isStaff } from "@lib/staff";
import { PROSE_MEASURE } from "@lib/prose";
import { CHECKOUT_TIERS, ENTERPRISE_TERMS, LIVE_LEAGUES, NOT_SOLD, TIERS, fmtCalls, labelList } from "@lib/tiers";
import { datasets, type DisplayPlan as Tier } from "@lib/planCatalog";
import { planReadiness } from "@lib/planReadiness";
import PlanFit from "@components/site/PlanFit";
import { blocker, serviceHolds, services, type Readiness } from "@lib/planFit";

/** Everyone once SDV_FLAG_PRICING=on (paid launch); until then org members, as a preview. */
const canSeePlans = async () => audience("pricing").everyone || (await platformSession())?.isOrgMember === true;

export async function generateMetadata(): Promise<Metadata> {
  if (!(await canSeePlans())) return {};
  return {
    title: "Pricing",
    ...(audience("pricing").everyone ? {} : { robots: { index: false } }),
    description: `SportsDataverse Data API plans: free, ${CHECKOUT_TIERS.map((n) => `$${TIERS[n].priceUsd}`).join(", ")} a month, and Enterprise by contract. The packages and open data stay free.`,
  };
}

// reads the signup switch and the session at request time, not at build
export const dynamic = "force-dynamic";

function features(t: Tier, ready: Readiness): string[] {
  // Enterprise's limits are a floor; the contract sets the real ones
  const from = t.priceFrom ? "From " : "";
  return [
    `${from}${fmtCalls(t.monthlyCalls)} calls a month`,
    `${from}${fmtCalls(t.perMinute)} requests a minute`,
    ...(t.maxRows ? [`Up to ${fmtCalls(t.maxRows)} rows a request`] : []),
    ...(!blocker(t,"history",ready) ? ["Historical play-by-play, box scores and models"] : []),
    ...datasets.filter(d => !blocker(t,d,ready)).map(d => services[d]),
    ...(!blocker(t,"graphql",ready) ? ["Historical GraphQL queries"] : []),
    ...(!blocker(t,"export",ready) ? ["Whole-season Parquet and CSV export"] : []),
    ...(!blocker(t,"live",ready) ? [`Live snapshots · ${LIVE_LEAGUES.join(", ")}`] : []),
    ...(!blocker(t,"subscription",ready) ? [`GraphQL subscriptions · ${t.streams} streams`] : []),
    ...(!blocker(t,"feed",ready) ? ["Live feed console"] : []),
    ...(t.name === "commercial" ? ENTERPRISE_TERMS : []),
  ];
}

function Action({ t, signup, checkout, signedIn }: { t: Tier; signup: boolean; checkout: boolean; signedIn: boolean }) {
  if (t.name === "commercial") {
    return (
      <Button asChild variant="outline" className="w-full">
        <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("SportsDataverse Enterprise plan")}`}>Contact us</a>
      </Button>
    );
  }
  if (t.name !== "scale" && !CHECKOUT_TIERS.includes(t.name)) {
    return signup ? (
      <Button asChild variant="outline" className="w-full">
        <Link href="/signup">Create a free account</Link>
      </Button>
    ) : (
      <Button variant="outline" className="w-full" disabled>
        Sign-up opens soon
      </Button>
    );
  }
  if (!checkout) {
    return (
      <Button className="w-full" disabled>
        Checkout unavailable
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
      {t.name === "scale" ? "Test checkout · " : "Choose "}{t.label}
    </BillingButton>
  );
}

/** Streamed: a plan audience asks sdv-db for the viewer's tier, and the plans must not wait for that. */
async function DocsLink() {
  if (!(await isFlagOn("api_docs"))) return null;
  return (
    <>
      {" "}
      See every endpoint in the{" "}
      <Link className="underline" href="/api-docs">
        API reference
      </Link>
      .
    </>
  );
}

export default async function PricingPage() {
  if (!(await canSeePlans())) notFound();
  const {plans,ready} = await planReadiness();
  const signup = ready.workspace;
  const session = await platformSession();
  const holds = isStaff(session) ? serviceHolds(plans, ready) : [];
  const checkout = signup && ready.catalog && checkoutEnabled();
  const signedIn = checkout && billingOwner(session) !== null;
  // Members can preview plans before comparison and product tabs launch.
  const tabs = await isFlagOn("pricing");
  return (
    <div className="mx-auto max-w-6xl px-4 pb-20">
      <PageHeader title="Pricing">
        Open releases and packages stay free. These plans cover the hosted Data API.{" "}
        {checkout ? `${labelList(CHECKOUT_TIERS)} are billed monthly through Stripe.` : "Paid checkout is closed."}
        <Suspense fallback={null}>
          <DocsLink />
        </Suspense>
      </PageHeader>
      {tabs ? <PricingTabs current="/pricing" /> : null}
      {!ready.catalog && <p role="status" className="mt-4">Showing standard prices and limits. Feature availability could not be verified.</p>}
      {holds.length > 0 && (
        <details className="mt-6 rounded-xl border bg-card px-5">
          <summary className="cursor-pointer py-3 font-semibold">Staff · Blocked features ({holds.length})</summary>
          <ul className="divide-y text-sm">
            {holds.map(({service, reason, team, plans: affected}) => (
              <li key={service} className="py-3">
                <strong>{services[service]}</strong> · {reason} · Contact {team}
                <p className="text-muted-foreground">{affected.join(", ")}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
      <PlanFit plans={plans} ready={ready}/>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {plans.filter(t => t.name !== "academic").map((t) => {
          return (
            <section id={t.name} key={t.name} className="flex flex-col rounded-lg border border-border bg-card p-5">
              <h2 className="font-display text-xl font-semibold uppercase tracking-wide">{t.label}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t.audience}</p>
              <p className="mt-3">
                {t.priceFrom ? <span className="text-sm text-muted-foreground">from </span> : null}
                <span className="font-display text-4xl font-bold">${t.priceUsd}</span>
                <span className="text-sm text-muted-foreground"> /month</span>
              </p>
              <ul className="mt-4 flex-1 space-y-2 text-sm">
                {features(t,ready).map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
              {t.name === "free" ? (
                <p className="mt-4 text-xs text-muted-foreground">
                  Sign up with a .edu or .ac.uk email for Academic: {fmtCalls(plans.find(t => t.name === "academic")!.monthlyCalls)} calls a month, free.
                </p>
              ) : null}
              <div className="mt-5">
                <Action t={t} signup={signup} checkout={checkout} signedIn={signedIn} />
              </div>
            </section>
          );
        })}
      </div>

      {commercialReview(session) && (
        <Link className="mt-6 inline-flex min-h-11 items-center underline" href="/pricing/commercial">
          Review commercial use · Staff draft
        </Link>
      )}
      <section className="mt-14">
        <h2 className="font-display text-2xl font-semibold uppercase tracking-wide">Not in any plan</h2>
        <div className={PROSE_MEASURE}>
          <p className="mt-3 text-muted-foreground">
            No plan includes a right to redistribute what the API adds to the open data releases, such as live
            play-by-play, NBA game reports and the transfer portal: use it in your own projects, models and analysis,
            and show values in your apps, articles and charts, but don&apos;t pass the data on in bulk. The{" "}
            {signup ? (
              <Link className="underline" href="/api-terms">
                API terms
              </Link>
            ) : (
              "API terms"
            )}{" "}
            say what that covers; a license to redistribute is quoted case by case.
          </p>
          <p className="mt-3 text-muted-foreground">
            We can&apos;t resell some data we use, so no plan includes it, Enterprise included. The API returns 403 for:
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
