import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import { ResetPasswordForm } from "@components/site/AccountForms";
import { signupEnabled } from "@lib/accountApi";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Asks for a link, or (sdv-db's `/reset-password?token=` link) sets the new password. */
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!signupEnabled()) notFound();
  const { token } = await searchParams;
  return (
    <div className="mx-auto max-w-xl px-4 pb-20">
      <PageHeader title="Reset your password">Reset links work once and expire after an hour.</PageHeader>
      <div className="mt-8">
        <ResetPasswordForm token={typeof token === "string" && token ? token : null} />
      </div>
    </div>
  );
}
