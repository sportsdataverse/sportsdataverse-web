import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import { VerifyEmailForm } from "@components/site/AccountForms";
import { signupEnabled } from "@lib/accountApi";

export const metadata: Metadata = { title: "Verify your email", robots: { index: false } };
export const dynamic = "force-dynamic";

/** sdv-db's verify link (`SDV_API_AUTH_LINK_BASE` + `/verify-email?token=`) opens here. */
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!signupEnabled()) notFound();
  const { token } = await searchParams;
  return (
    <div className="mx-auto max-w-xl px-4 pb-20">
      <PageHeader title="Verify your email">Your address is confirmed once you choose a password.</PageHeader>
      <div className="mt-8">
        <VerifyEmailForm token={typeof token === "string" ? token : ""} />
      </div>
    </div>
  );
}
