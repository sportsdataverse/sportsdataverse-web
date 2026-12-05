import type { Metadata } from "next";
import Link from "next/link";
import PageHeader from "@components/site/PageHeader";

export const metadata: Metadata = {
  title: "Thanks for subscribing",
  robots: { index: false },
};

// Stripe returns here with ?session_id=...; the plan is applied by the Data API
// from Stripe's webhook, so this page only says what happens next.
export default function BillingSuccessPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-20">
      <PageHeader title="Thanks for subscribing">
        Your plan is applied to your account as soon as Stripe confirms the payment, usually within a
        minute or two.
      </PageHeader>
      <div className="mt-8 space-y-4 text-base">
        <p>
          Your API keys keep working as they are; the plan&apos;s limits apply to them as soon as it is
          active.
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
