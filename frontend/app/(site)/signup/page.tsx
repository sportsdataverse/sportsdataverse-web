import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import { SignUpForm } from "@components/site/AccountForms";
import { googleEnabled, signupEnabled } from "@lib/accountApi";

export const metadata: Metadata = { title: "Create an account" };
export const dynamic = "force-dynamic";

export default function SignUpPage() {
  if (!signupEnabled()) notFound();
  return (
    <div className="mx-auto max-w-xl px-4 pb-20">
      <PageHeader title="Create an account">
        Enter your email and we&apos;ll send a link. You choose your password on that link&apos;s page.
      </PageHeader>
      <div className="mt-8 space-y-6">
        <SignUpForm />
        <p className="text-sm text-muted-foreground">
          Rather not use a password? <Link href="/signin" className="text-primary underline-offset-4 hover:underline">Sign in</Link> with {googleEnabled() ? "Google, GitHub" : "GitHub"} or an email link.
        </p>
      </div>
    </div>
  );
}
