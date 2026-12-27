import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@lib/auth";
import { signupEnabled, ownerApi } from "@lib/accountApi";
import { boardKey } from "@lib/boardAccess";
import { canRank } from "@lib/statTables";
import Dashboard from "@components/site/Dashboard";
import PageHeader from "@components/site/PageHeader";

export const metadata = {title:"Research dashboard",robots:{index:false}};
export const dynamic = "force-dynamic";
export default async function DashboardPage() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || !signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Fdashboard");
  const account = await ownerApi({owner,method:"GET",path:"/v1/me/usage"}).then(r=>r.ok?r.json():null).catch(()=>null);
  const storage = boardKey(owner,secret);
  return <div className="mx-auto max-w-6xl space-y-5 px-4 pb-20">
    <Link href="/workspace" className="underline">Data workspace</Link>
    <PageHeader title="Research dashboard">Pin queries and annotate results. Refresh only the panels you need.</PageHeader>
    {account?.owner===owner && account.metered===true && canRank(account.tier)
      ? <Dashboard storage={storage} key={storage}/> : <p>Dashboard access requires Hobby or higher.</p>}
  </div>;
}
