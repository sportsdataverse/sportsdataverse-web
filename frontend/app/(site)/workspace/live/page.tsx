import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { liveCap } from "@lib/liveAccess";
import { configuredFeed } from "@lib/liveSource";
import PageHeader from "@components/site/PageHeader";
import LiveConsole from "@components/site/LiveConsole";

export const metadata = { title: "Live feed console", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function LivePage() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Flive");
  const usage = await ownerApi({ owner, method: "GET", path: "/v1/me/usage" })
    .then(r => r.ok ? r.json() : null).catch(() => null);
  const cap = liveCap(usage, owner);
  return <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
    <PageHeader title="Live feed console">Inspect play order, scoring corrections and reconnects.</PageHeader>
    <div className="flex flex-wrap gap-4 text-sm underline">
      <Link href="/workspace">Back to workspace</Link>
      <Link prefetch={false} href="/workspace/live/slate">Multi-game monitor</Link>
    </div>
    {usage?.owner !== owner || usage.metered !== true ? <p role="alert">Unable to verify account access.</p> :
      cap ? <LiveConsole key={owner} delayOwner={process.env.SDV_BROADCAST_DELAY === "1" ? owner : undefined} cap={cap} leagues={configuredFeed()?.leagues ?? []} /> :
      <p>The console requires live feed access on Live or Enterprise. <Link className="underline" href="/pricing">Compare plans</Link></p>}
  </div>;
}
