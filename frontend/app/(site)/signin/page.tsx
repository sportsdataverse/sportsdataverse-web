import type { Metadata } from "next";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import { SignInPanel } from "@components/site/AccountForms";
import { googleEnabled, safeCallback, signupEnabled } from "@lib/accountApi";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Customer sign-in; 404 while customer accounts are off. Members keep the nav's GitHub sign-in. */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string; error?: string }>;
}) {
  if (!signupEnabled()) notFound();
  const { callbackUrl, error } = await searchParams;
  return (
    <div className="mx-auto max-w-xl px-4 pb-20">
      <PageHeader title="Sign in">Use the SportsDataverse Data API, manage your keys and see your usage.</PageHeader>
      <div className="mt-8">
        <SignInPanel
          google={googleEnabled() && Boolean(process.env.GOOGLE_ID && process.env.GOOGLE_SECRET)}
          callbackUrl={callbackUrl ? safeCallback(callbackUrl) : "/account"}
          githubCallbackUrl={callbackUrl ? safeCallback(callbackUrl) : "/"}
          error={typeof error === "string" ? error : null}
        />
      </div>
    </div>
  );
}
