import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import AccountDataControls from "@components/site/AccountDataControls";
import { budgetFor } from "@lib/keyBudget";
import AccountKeys from "@components/site/AccountKeys";
import UsagePlanner from "@components/site/UsagePlanner";
import { usageSnapshot } from "@lib/usagePlanner";
import AccountProfile from "@components/site/AccountProfile";
import AccountSecurity from "@components/site/AccountSecurity";
import BillingButton from "@components/site/BillingButton";
import BillingHistory from "@components/site/BillingHistory";
import { Button } from "@components/ui/button";
import { CONTACT_EMAIL } from "@content/links";
import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { loadProfile } from "@lib/accountData";
import { canChangePlan } from "@lib/billing";
import { audience, flagOn } from "@lib/flags";
import { URGENT, canDesignate, loadAccount, siteManaged, subscriptionLine, type KeyMeta, type Subscription, type Usage } from "@lib/accountKeys";
import { CHECKOUT_TIERS, fmtCalls, labelList } from "@lib/tiers";
import { planCatalog } from "@lib/planCatalog";

export const metadata: Metadata = { title: "Your account", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Statuses that still bill: the card is "charged", not just on file. */
const LIVE = new Set(["active", "trialing", "past_due", "unpaid"]);

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/** The signed-in customer's plan, usage and API keys; 404 while customer accounts are off. */
export default async function AccountPage() {
  if (!signupEnabled()) notFound();
  const session = await auth();
  const owner = session?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Faccount");
  const who = session.user?.email ?? session.login ?? owner;
  const send = (method: "GET" | "POST", path: `/v1/me/${string}`, body?: unknown) => ownerApi({ method, path, owner, body });
  const email = owner.startsWith("email:") ? owner.slice("email:".length) : null;
  const [got, profile] = await Promise.all([loadAccount(send, owner), email ? loadProfile(send) : null]);
  // sdv-db never saw this email: owner prove its address: a fresh sign-in does (no retry)
  if ("problem" in got && got.problem === "not-proved") redirect("/signin?callbackUrl=%2Faccount&error=not_proved");
  // decided from what is already read (isFlagOn would read the session and the plan again)
  const docs = flagOn("api_docs", { isOrgMember: session.isOrgMember, role: session.role, plan: "usage" in got ? got.usage.tier : (got.tier ?? null) });

  return (
    <div className="mx-auto max-w-3xl px-4 pb-20">
      <PageHeader title="Your account">
        Signed in as <strong className="break-all">{who}</strong>.
        {docs ? (
          <>
            {" "}
            Every endpoint is in the{" "}
            <Link className="underline" href="/api-docs">
              API reference
            </Link>
            .
          </>
        ) : null}
      </PageHeader>

      {"problem" in got ? (
        <p role="alert" className="mt-8 text-sm">
          {got.problem === "no-plan" ? (
            <>
              This account has no self-serve plan.{" "}
              {session.isOrgMember ? (
                <>
                  Members manage their keys on the{" "}
                  <Link className="underline" href="/platform">
                    platform
                  </Link>
                  .
                </>
              ) : (
                <>
                  If that looks wrong, write to{" "}
                  <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
                    {CONTACT_EMAIL}
                  </a>
                  .
                </>
              )}
            </>
          ) : got.problem === "suspended" ? (
            <>
              This account is suspended: its keys and the pages here are switched off. Write to{" "}
              <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
                {CONTACT_EMAIL}
              </a>
              . If it has a paid plan, that can still be changed or canceled below.
            </>
          ) : (
            "Your account can't be loaded right now. Try again later."
          )}
        </p>
      ) : (
        <>
          <Button asChild className="mt-4"><Link href="/workspace">Open data workspace</Link></Button>
          <Loaded {...got} owner={owner} showPlans={audience("pricing").everyone || !!session.isOrgMember} />
        </>
      )}
      {/* email customers with an account (sdv-db refuses these for none); a GitHub session is not versioned, so it can't be ended from here */}
      {"problem" in got && got.problem === "suspended" ? (
        <div className="mt-4">
          <BillingButton from="/account" variant="outline">
            Manage billing
          </BillingButton>
        </div>
      ) : null}
      {email && !("problem" in got && (got.problem === "no-plan" || got.problem === "suspended")) ? (
        <div className="mt-6 space-y-6">
          {profile ? <AccountProfile email={email} displayName={profile.display_name} /> : null}
          {/* without a profile answer, the form shows: sdv-db says if there is no password */}
          <AccountSecurity email={email} hasPassword={profile?.has_password ?? true} />
          <AccountDataControls email={email} />
        </div>
      ) : null}
    </div>
  );
}

async function Loaded({
  usage: u,
  budget,
  keys,
  subscription,
  owner,
  showPlans,
}: {
  showPlans: boolean;
  usage: Usage;
  budget?: unknown;
  keys: KeyMeta[];
  subscription: Subscription | null;
  owner: string;
}) {
  const tier = (await planCatalog()).find(t => t.name === u.tier);
  const snapshot = usageSnapshot(u, owner);
  const pct = snapshot && snapshot.left > 0 ? Math.floor(snapshot.used / snapshot.quota * 100) : 100;
  const environments = process.env.SDV_KEY_ENVIRONMENTS === "1" && canDesignate(u, owner);
  const calls = Object.fromEntries(u.keys.map((k) => [k.key_id, k.calls]));
  const line = subscriptionLine(subscription, fmtDate);
  return (
    <div className="mt-8 space-y-6">
      <section className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-semibold uppercase tracking-wide">{tier?.label ?? u.tier} plan</h2>
          {showPlans ? (
            <Link className="text-sm underline" href="/pricing">
              See plans
            </Link>
          ) : null}
        </div>
        {line ? <p className={`mt-2 text-sm ${URGENT.has(subscription?.status ?? "") ? "text-destructive" : "text-muted-foreground"}`}>{line}</p> : null}
        {snapshot ? (
          <div className="mt-4 space-y-2 text-sm">
            <p>
              <strong>{fmtCalls(snapshot.used)}</strong> of {fmtCalls(snapshot.quota)} calls this month
              {snapshot.rate !== null ? ` · Up to ${fmtCalls(snapshot.rate)} requests a minute` : null}.
            </p>
            <div
              role="progressbar"
              aria-label="Calls used this month"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-valuetext={`${fmtCalls(snapshot.used)} of ${fmtCalls(snapshot.quota)} calls`}
              className="h-2 overflow-hidden rounded-full bg-muted"
            >
              <div className={`h-full ${pct >= 90 ? "bg-destructive" : "bg-primary"}`} style={{ width: `${pct}%` }} />
            </div>
            <UsagePlanner snapshot={snapshot} />
          </div>
        ) : u.metered === false && u.quota === null ? (
          <p className="mt-4 text-sm">Unmetered.</p>
        ) : (
          <p className="mt-4 text-sm">Current usage could not be verified. Reload before planning a job.</p>
        )}
      </section>

      <AccountKeys key={owner} environments={environments}
        initialBudget={process.env.SDV_KEY_BUDGETS === "1" ? budgetFor(u, owner, budget) : null}
        initial={keys
          .filter((k) => !k.disabled)
          .map((k) => ({ key_id: k.key_id, note: k.note, created_at: k.created_at, last_used: k.last_used ?? null, calls: calls[k.key_id] ?? 0, managed: siteManaged(k.scopes), environment: environments ? k.environment : null }))}
        allowed={u.max_keys ?? tier?.keys ?? 1}
      />

      <section className="rounded-lg border border-border bg-card p-5">
        <h2 className="font-display text-xl font-semibold uppercase tracking-wide">Billing</h2>
        {(CHECKOUT_TIERS as readonly string[]).includes(u.tier) || tier?.name === "scale" ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              You&apos;re on {tier?.label ?? u.tier}. Change or cancel the plan, update your card or get invoices on Stripe.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {/* Stripe's plan picker: it shows the new price and asks before charging */}
              {canChangePlan(subscription) ? (
                <BillingButton from="/account" flow="plan">
                  Change plan
                </BillingButton>
              ) : null}
              <BillingButton from="/account" variant="outline">
                Manage billing
              </BillingButton>
            </div>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              You&apos;re on {tier?.label ?? u.tier}. {showPlans ? `${labelList(CHECKOUT_TIERS)} are billed monthly through Stripe.` : null}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {showPlans ? (
                <Button asChild variant="outline">
                  <Link href="/pricing">See paid plans</Link>
                </Button>
              ) : null}
              {/* a lapsed plan (unpaid, paused) is free here but is fixed in billing */}
              {subscription?.billing ? (
                <BillingButton from="/account" variant="outline">
                  Manage billing
                </BillingButton>
              ) : null}
            </div>
          </>
        )}
        {subscription?.billing ? (
          <Suspense
            fallback={
              <p role="status" className="mt-4 text-sm text-muted-foreground">
                Loading your card and invoices…
              </p>
            }
          >
            <BillingHistory owner={owner} live={LIVE.has(subscription.status ?? "")} />
          </Suspense>
        ) : null}
      </section>
    </div>
  );
}
