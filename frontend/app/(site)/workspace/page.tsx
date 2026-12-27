import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import Workspace from "@components/site/Workspace";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";

export const metadata = { title: "Data workspace", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function WorkspacePage() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace");
  const usage = await ownerApi({ method: "GET", path: "/v1/me/usage", owner })
    .then(async (r) => r.ok ? r.json() : null).catch(() => null);
  if (usage?.owner !== owner || !usage.metered || !Array.isArray(usage.features)) {
    return <p role="alert" className="mx-auto max-w-3xl px-4 py-16">This workspace is unavailable. <Link className="underline" href="/account">Check your account</Link></p>;
  }
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
      <PageHeader title="Data workspace">Browse available datasets and run queries against your monthly allowance.</PageHeader>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5">
        <strong className="text-xl">{usage.label} plan</strong>
        <span className="tabular-nums">{usage.used.toLocaleString("en-US")} of {usage.quota.toLocaleString("en-US")} calls used this month</span>
        <Link className="text-sm underline" href="/account">Manage account</Link>
      </div>
      <Workspace bulk={usage.features.includes("bulk_export")} />
    </div>
  );
}
