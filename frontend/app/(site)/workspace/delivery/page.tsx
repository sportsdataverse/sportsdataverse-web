import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { evidenceAccess } from "@lib/workspaceEvidence";
import PageHeader from "@components/site/PageHeader";
import DeliveryPreview from "@components/site/DeliveryPreview";

export const metadata = { title: "Delivery previews", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function DeliveryPage() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Fdelivery");
  const usage = await ownerApi({ owner, method: "GET", path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  const access = evidenceAccess(usage, owner);
  return <div className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
    <PageHeader title="Delivery previews">Plan a recurring report and check its format.</PageHeader>
    <Link href="/workspace" className="text-sm underline">Back to workspace</Link>
    {process.env.SDV_REPORTS_ENABLED === "1" && <Link href="/account/report" className="block underline">Manage scheduled queries and private report email</Link>}
    {access === "unavailable" ? <p role="alert">Unable to verify account access.</p> :
      access === "upgrade" ? <p>Delivery previews require Developer or above. <Link className="underline" href="/pricing">Compare plans</Link></p> :
      <>
        <p className="rounded-md border bg-muted p-4 text-sm"><strong>Preview only.</strong> No email is sent, no background job runs and no quota is spent.
          Settings and simulated history are cleared when you leave this page.</p>
        <DeliveryPreview />
      </>}
  </div>;
}
