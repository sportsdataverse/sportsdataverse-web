import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import { MagicLinkConfirm } from "@components/site/AccountForms";
import { peekMagicLink, signupEnabled } from "@lib/accountApi";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Where an emailed sign-in link lands. Opening it spends nothing; the button does. */
export default async function MagicLinkPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!signupEnabled()) notFound();
  const { token } = await searchParams;
  const peek = await peekMagicLink(token);
  return (
    <div className="mx-auto max-w-xl px-4 pb-20">
      <PageHeader title="Sign in">Finish signing in with the link we emailed you.</PageHeader>
      <div className="mt-8">
        <MagicLinkConfirm
          token={typeof token === "string" ? token : ""}
          email={"email" in peek ? peek.email : null}
          unavailable={"problem" in peek && peek.problem === "unavailable"}
        />
      </div>
    </div>
  );
}
