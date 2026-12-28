import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import Transfers from "@components/site/Transfers";
import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { canRank } from "@lib/statTables";
import { canCompare } from "@lib/lineups";

export const metadata = { title: "Basketball transfers", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TransfersPage() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Ftransfers");
  const account = await ownerApi({owner, method:"GET", path:"/v1/me/usage"})
    .then(r => r.ok ? r.json() : null).catch(() => null);
  const allowed = account?.owner === owner && account.metered === true && Array.isArray(account.features)
    && canRank(account.tier) && account.features.includes("transfer_portal");
  const fit = allowed && canCompare(account.tier) && account.features.includes("transfer_fit");
  return <div className="mx-auto max-w-6xl space-y-5 px-4 pb-20">
    <Link className="underline" href="/workspace">Data workspace</Link>
    <PageHeader title="Basketball transfers">Follow college moves by spring transfer window or compare the projected change in team strength for a playing season.</PageHeader>
    {allowed ? <Transfers year={new Date().getUTCFullYear()} fit={{
      mbb: Boolean(fit && process.env.SDV_MBB_TRANSFER_FIT_VERSION?.trim()),
      wbb: Boolean(fit && process.env.SDV_WBB_TRANSFER_FIT_VERSION?.trim()),
    }}/> : <p>Portal entries start on Hobby. Access requires an active account with transfer portal permission.</p>}
  </div>;
}
