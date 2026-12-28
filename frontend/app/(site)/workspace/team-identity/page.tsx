import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import TeamIdentity from "@components/site/TeamIdentity";
import { signupEnabled, ownerApi } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { canRank } from "@lib/statTables";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Team identity explorer",
  robots: { index: false },
};

export default async function TeamIdentityPage() {
  if (!signupEnabled() || process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS !== "1")
    notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Fteam-identity");
  const usage = await ownerApi({ method: "GET", path: "/v1/me/usage", owner })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (usage?.owner !== owner || usage.metered !== true || !canRank(usage.tier))
    return (
      <p role="alert">
        Team profiles require a metered Hobby account or higher.{" "}
        <Link href="/workspace">Back to workspace</Link>
      </p>
    );
  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pb-20">
      <PageHeader title="Team identity explorer">
        Compare pace, play mix and offensive efficiency against the same league.
      </PageHeader>
      <Link href="/workspace" className="underline">
        Back to workspace
      </Link>
      <TeamIdentity key={owner} />
    </div>
  );
}
