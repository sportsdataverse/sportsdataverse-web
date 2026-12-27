import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import LineupExplorer from "@components/site/LineupExplorer";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { canCompare } from "@lib/lineups";

export const metadata = { title: "Basketball lineup explorer", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Lineups() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Flineups");
  const usage = await ownerApi({ method: "GET", owner, path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  return <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
    <PageHeader title="Basketball lineups">Compare five-player groups and player on/off splits for college basketball.</PageHeader>
    <Link href="/workspace" className="underline">Back to workspace</Link>
    {usage?.owner !== owner || usage.metered !== true
      ? <p role="alert">Unable to confirm workspace access.</p>
      : canCompare(usage.tier)
        ? <LineupExplorer season={String(new Date().getUTCFullYear() - 1)} />
        : <p>Lineup comparisons start on Developer.</p>}
  </div>;
}
