import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import WorkspaceQuery from "@components/site/WorkspaceQuery";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { firstQuery } from "@lib/firstProject";
import { canRank } from "@lib/statTables";
import { evidenceAccess } from "@lib/workspaceEvidence";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Your first schedule project",
  robots: { index: false },
};

export default async function TutorialWorkspace({
  searchParams,
}: {
  searchParams: Promise<{ games?: string | string[] }>;
}) {
  if (!signupEnabled()) notFound();
  const { games } = await searchParams;
  if (typeof games !== "string" || !/^[123]$/.test(games)) notFound();
  const owner = (await auth())?.owner;
  if (!owner)
    redirect(
      "/signin?callbackUrl=" +
        encodeURIComponent("/workspace/tutorial?games=" + games),
    );
  const usage = await ownerApi({ method: "GET", path: "/v1/me/usage", owner })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (
    usage?.owner !== owner ||
    usage.metered !== true ||
    !Array.isArray(usage.features)
  )
    return (
      <p role="alert">
        We could not verify your workspace.{" "}
        <Link className="underline" href="/data/tutorial">
          Return to the free example
        </Link>
      </p>
    );
  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
      <PageHeader title="Your first schedule project">
        Open the latest 2025 college basketball scores for the same page of
        games.
      </PageHeader>
      <p>
        Run the query for all permitted columns and compare the five tutorial
        fields against the archive. Save these filters to a private project to
        repeat the check. The project stores filters only.
      </p>
      <Link
        className="inline-flex min-h-11 items-center underline"
        href="/workspace"
      >
        Open your saved queries in the workspace
      </Link>
      <WorkspaceQuery
        key={owner + ":" + games}
        initial={firstQuery(Number(games))}
        chartStudio={canRank(usage.tier)}
        bulk={usage.features.includes("bulk_export")}
        evidence={evidenceAccess(usage, owner)}
      />
    </div>
  );
}
