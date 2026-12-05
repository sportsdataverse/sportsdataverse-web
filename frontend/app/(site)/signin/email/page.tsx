import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import { MagicLinkConfirm } from "@components/site/AccountForms";
import { signupEnabled } from "@lib/accountApi";
import { peekMagicToken } from "@lib/magicLink";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Where an emailed sign-in link lands. Opening it spends nothing; the button does. */
export default async function MagicLinkPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!signupEnabled()) notFound();
  const { token } = await searchParams;
  const { connectToDatabase } = await import("@lib/mongodb");
  const { db } = await connectToDatabase();
  const email = await peekMagicToken(db, token);
  return (
    <div className="mx-auto max-w-xl px-4 pb-20">
      <PageHeader title="Sign in">Finish signing in with the link we emailed you.</PageHeader>
      <div className="mt-8">
        <MagicLinkConfirm token={typeof token === "string" ? token : ""} email={email} />
      </div>
    </div>
  );
}
