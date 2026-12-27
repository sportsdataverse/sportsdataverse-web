import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import FootballFinder from "@components/site/FootballFinder";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { canRank } from "@lib/statTables";
import { finderPath, finderView } from "@lib/footballFinder";

export const metadata = { title: "Football finders", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Finders({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!signupEnabled()) notFound();
  const parsed = finderView.safeParse(await searchParams);
  const initial = parsed.success ? parsed.data : null;
  const path = initial ? finderPath(initial) : "/workspace/finders";
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=" + encodeURIComponent(path));
  const usage = await ownerApi({ method: "GET", owner, path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  return <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
    <PageHeader title="Football finders">Find player, team and coach performances in college football and the NFL.</PageHeader>
    <Link href="/workspace" className="underline">Back to workspace</Link>
    {usage?.owner !== owner || usage.metered !== true
      ? <p role="alert">Unable to confirm workspace access.</p>
      : canRank(usage.tier)
        ? <FootballFinder key={path} initial={initial} season={String(new Date().getUTCFullYear() - 1)} />
        : <p>Football finders start on Hobby.</p>}
  </div>;
}
