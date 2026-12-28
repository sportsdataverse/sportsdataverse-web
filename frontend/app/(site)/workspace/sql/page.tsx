import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { evidenceAccess } from "@lib/workspaceEvidence";
import PageHeader from "@components/site/PageHeader";
import ResearchNotebook from "@components/site/ResearchNotebook";
import PublicSql from "@components/site/PublicSql";
import WarehouseBuilder from "@components/site/WarehouseBuilder";

export const metadata = { title: "Advanced SQL and filters", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SqlWorkspace() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Fsql");
  const usage = await ownerApi({ owner, method: "GET", path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  const access = evidenceAccess(usage, owner);
  return <div className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
    <PageHeader title="Advanced SQL and filters">Join two seasons locally or query the warehouse through the API.</PageHeader>
    <Link href="/data/sql" className="text-sm underline">Free browser SQL explorer</Link>
    {access === "unavailable" ? <p role="alert">Unable to verify access.</p> :
      access === "upgrade" ? <p>Advanced SQL starts on Developer. <Link href="/pricing" className="underline">Compare plans</Link></p> :
      <>{access === "available" && process.env.SDV_NOTEBOOKS === "1" && <ResearchNotebook key={owner} owner={owner} />}<PublicSql advanced />{access === "available" ? <WarehouseBuilder /> : <p>API quota exhausted. Local SQL remains available.</p>}</>}
  </div>;
}
