import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { canRank } from "@lib/statTables";
import PageHeader from "@components/site/PageHeader";
import PlayerForm from "@components/site/PlayerForm";

export const metadata = { title: "Player form and shot splits", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function FormPage() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Fform");
  const usage = await ownerApi({ owner, method: "GET", path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  return <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
    <PageHeader title="Player form and shot splits">Compare rolling box scores with shooting locations across a season.</PageHeader>
    <Link href="/workspace" className="text-sm underline">Back to workspace</Link>
    {usage?.owner !== owner || usage.metered !== true ? <p role="alert">Unable to verify account access.</p> :
      canRank(usage.tier) ? <PlayerForm defaultSeason={new Date().getUTCFullYear() - 1} /> :
      <p>Player reports start on Hobby. <Link className="underline" href="/pricing">Compare plans</Link></p>}
  </div>;
}
