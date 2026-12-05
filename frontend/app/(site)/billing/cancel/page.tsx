import type { Metadata } from "next";
import Link from "next/link";
import PageHeader from "@components/site/PageHeader";

export const metadata: Metadata = {
  title: "Checkout cancelled",
  robots: { index: false },
};

export default function BillingCancelPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pb-20">
      <PageHeader title="Checkout cancelled">
        Nothing was charged and your account is unchanged.
      </PageHeader>
      <div className="mt-8 space-y-4 text-base">
        <p>
          <Link href="/pricing" className="underline">
            Back to the plans
          </Link>{" "}
          when you are ready, or{" "}
          <Link href="/account" className="underline">
            go to your account
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
