import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { evidenceAccess } from "@lib/workspaceEvidence";
import PageHeader from "@components/site/PageHeader";
import MatchupPreview from "@components/site/MatchupPreview";
import { example, approved } from "@lib/matchupReport";
import ReleaseWatch from "@components/site/ReleaseWatch";
import DeliveryPreview from "@components/site/DeliveryPreview";

export const metadata = { title: "Delivery previews", robots: { index: false } };
export const dynamic = "force-dynamic";

function approvedArchive() {
  if (process.env.SDV_MATCHUP_PREVIEW !== "1") return null;
  const raw = process.env.SDV_MATCHUP_SNAPSHOTS;
  if (!raw) return [example];
  try {
    if (raw.length > 100000) return null;
    const data = approved.parse(JSON.parse(raw)).filter(s => Date.parse(s.published) <= Date.now());
    return data.length ? data : null;
  } catch { return null; }
}

async function checkAccess(owner: string) {
  const usage = await ownerApi({ owner, method: "GET", path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  return evidenceAccess(usage, owner);
}

export default async function DeliveryPage() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Fdelivery");
  const access = await checkAccess(owner);
  async function verifyAction() {
    "use server";
    if (!signupEnabled() || !owner || (await auth())?.owner !== owner) return false;
    return (await checkAccess(owner)) === "available";
  }
  const archive = access === "available" ? approvedArchive() : null;
  return <div className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
    <PageHeader title="Delivery previews">Plan a recurring report and check its format.</PageHeader>
    <Link href="/workspace" className="text-sm underline">Back to workspace</Link>
    {process.env.SDV_REPORTS_ENABLED === "1" && <Link href="/account/report" className="block underline">Manage scheduled queries and private report email</Link>}
    {access === "unavailable" ? <p role="alert">Unable to verify account access.</p> :
      access === "upgrade" ? <p>Delivery previews require Developer or above. <Link className="underline" href="/pricing">Compare plans</Link></p> :
      <>
        <p className="rounded-md border bg-muted p-4 text-sm"><strong>Preview only.</strong> No email is sent, no background job runs and no quota is spent.
          Settings and simulated history are cleared when you leave this page.</p>
        {archive && <MatchupPreview key={owner} archive={archive} />}
        {access === "available" && <ReleaseWatch key={"watch-" + owner} verifyAction={verifyAction} />}
        <DeliveryPreview />
      </>}
  </div>;
}
