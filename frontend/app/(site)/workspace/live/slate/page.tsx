import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { liveCap } from "@lib/liveAccess";
import { replayIds } from "@lib/replayGames";
import PageHeader from "@components/site/PageHeader";
import LiveConsole from "@components/site/LiveConsole";

export const metadata = { title: "Multi-game monitor", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SlatePage() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Flive%2Fslate");
  const usage = await ownerApi({ owner, method: "GET", path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  const cap = liveCap(usage, owner);
  return <div className="mx-auto max-w-7xl space-y-6 px-4 pb-20">
    <PageHeader title="Multi-game monitor">Run independent fictional basketball feeds side by side.</PageHeader>
    <Link href="/workspace/live" className="text-sm underline">Single-game console</Link>
    {usage?.owner !== owner || usage.metered !== true ? <p role="alert">Unable to verify account access.</p> :
      !cap ? <p>The monitor requires live feed access on Live or Enterprise. <Link className="underline" href="/pricing">Compare plans</Link></p> :
      <>
        <p>Start any combination of games. Your account allows {cap} concurrent workspace streams across all tabs.
          Hill vs Valley pauses after the first play to demonstrate a stalled feed. Real league streams are unavailable here.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {replayIds.map(id => <LiveConsole key={id} cap={cap} leagues={[]} replay={id} />)}
        </div>
      </>}
  </div>;
}
