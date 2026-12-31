import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import GraphqlWorkbench from "@components/site/GraphqlWorkbench";
import HistoryExplorer from "@components/site/HistoryExplorer";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { graphAccess, graphFlags } from "@lib/graphqlWorkbench";
import { scalePreview } from "@lib/planCatalog";

export const metadata = { title: "GraphQL workbench", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Graphql() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Fgraphql");
  const usage = await ownerApi({ method: "GET", owner, path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  const access = graphAccess(usage, owner);
  return <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
    <PageHeader title="GraphQL workbench">Explore historical college football and NFL seasons. Check a live connection on Live or Enterprise.</PageHeader>
    <Link href="/workspace" className="underline">Back to workspace</Link>
    {usage?.owner !== owner ? <p role="alert">Unable to confirm workspace access.</p>
      : access ? <>
        {scalePreview(process.env) && <HistoryExplorer />}
        <GraphqlWorkbench canStream={access.cap > 0} flags={graphFlags()} />
      </>
      : <p>Historical queries require Scale, Live or Enterprise with GraphQL enabled.</p>}
  </div>;
}
