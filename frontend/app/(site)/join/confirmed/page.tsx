import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL } from "@content/links";
import PageHeader from "@components/site/PageHeader";
import FollowUs from "@components/site/FollowUs";

export const metadata: Metadata = { title: "Newsletter confirmation", robots: { index: false } };

const COPY = {
  ok: { title: "You're on the list", body: "Your email is confirmed. The next issue will find you." },
  retry: { title: "We couldn't confirm your subscription yet", body: "Wait a minute, then open the original link in your email again. If that still doesn't work, contact us for help." },
  expired: { title: "That link has expired", body: "Confirmation links last 7 days. Sign up again and we'll send a fresh one." },
  invalid: { title: "That link didn't work", body: "It may have been cut off in your mail client. Sign up again and we'll send a fresh one." },
} as const;

export default async function ConfirmedPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const { state } = await searchParams;
  const key: keyof typeof COPY = state && Object.hasOwn(COPY, state) ? (state as keyof typeof COPY) : "ok";
  const c = COPY[key];
  return (
    <div className="mx-auto max-w-3xl px-4 pb-20">
      <PageHeader title={c.title}>{c.body}</PageHeader>
      <div className="mt-10 space-y-10">
        {key === "ok" ? (
          <FollowUs placement="confirmed" />
        ) : key === "retry" ? (
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary underline-offset-4 hover:underline">Contact us</a>
        ) : (
          <Link href="/join" className="text-primary underline-offset-4 hover:underline">Sign up again</Link>
        )}
      </div>
    </div>
  );
}
