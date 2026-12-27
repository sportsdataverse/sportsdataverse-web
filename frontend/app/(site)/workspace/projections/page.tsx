import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import Projections from "@components/site/Projections";
import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { availableProjections } from "@lib/projectionReport";

export const metadata = { title: "Projection explorer", robots: { index: false } };
export const dynamic = "force-dynamic";
const models = "https://github.com/sportsdataverse/sportsdataverse-py/blob/def2d40227f4661086b7e2b90560845f04aef9f8/sportsdataverse/";

export default async function ProjectionsPage() {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  if (!owner) redirect("/signin?callbackUrl=%2Fworkspace%2Fprojections");
  const options = await availableProjections({enabled:true, owner:async()=>owner, send:call=>ownerApi(call)})
    .catch(() => new Response(null, {status:503}));
  return <div className="mx-auto max-w-6xl space-y-5 px-4 pb-20">
    <Link href="/workspace" className="underline">Data workspace</Link>
    <PageHeader title="Projection explorer">Compare a forecast with the result once the source reports it.</PageHeader>
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      <p><a className="font-semibold underline" href={models+"nba/nba_projected_box.py"}>NBA model notes</a> · Playing probability is separate from minutes and box scores, which assume the player appears.</p>
      <p><a className="font-semibold underline" href={models+"mbb/mbb_preseason.py"}>College model notes</a> · Regular-season wins and adjusted margin use the prior season and conference. Ranges target 80% coverage.</p>
    </div>
    {options instanceof Response ? <p>{options.status === 403 ? "Forecasts start on Hobby." : "Unable to check account access."}</p>
      : options.length ? <Projections options={options} season={new Date().getUTCFullYear()}/>
      : <p>No projection sources are available in your workspace yet.</p>}
  </div>;
}
