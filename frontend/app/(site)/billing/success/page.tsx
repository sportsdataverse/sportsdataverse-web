import type { Metadata } from "next";
import Link from "next/link";
import PageHeader from "@components/site/PageHeader";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { billingOwner } from "@lib/billing";
import { TIERS, type Tier } from "@lib/tiers";

export const metadata: Metadata = {
  title: "Thanks for subscribing",
  robots: { index: false },
};
export const dynamic = "force-dynamic";

/** The plan sdv-db has on the signed-in account now, or null when it can't say. */
async function currentPlan(): Promise<string | null> {
  if (!signupEnabled()) return null;
  const owner = billingOwner(await auth());
  if (!owner) return null;
  try {
    const res = await ownerApi({ method: "GET", path: "/v1/me/usage", owner });
    if (!res.ok) return null;
    const { tier } = (await res.json()) as { tier?: unknown };
    if (typeof tier !== "string") return null;
    return (TIERS as Record<string, Tier>)[tier]?.label ?? tier;
  } catch {
    return null;
  }
}

// Stripe returns here with ?session_id=...; the plan is applied by the Data API
// from Stripe's webhook, which can land a few seconds after the buyer does.
export default async function BillingSuccessPage() {
  const plan = await currentPlan();
  return (
    <div className="mx-auto max-w-3xl px-4 pb-20">
      <PageHeader title="Thanks for subscribing">
        {plan ? (
          <>
            Your account is on the <strong>{plan}</strong> plan.
          </>
        ) : (
          "Your plan is applied to your account as soon as Stripe confirms the payment."
        )}
      </PageHeader>
      <div className="mt-8 space-y-4 text-base">
        <p>
          The new plan can take a few seconds to show after you pay. If it still shows your old plan, reload this
          page in a moment.
        </p>
        <p>
          Your API keys keep working as they are; the plan&apos;s limits apply to them as soon as it is active.
        </p>
        <p>
          <Link href="/account" className="underline">
            Go to your account
          </Link>{" "}
          to see your plan and usage, or to change, cancel or update your card.
        </p>
      </div>
    </div>
  );
}
