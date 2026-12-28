import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import PageHeader from "@components/site/PageHeader";
import { canRank, parseView, viewPath } from "@lib/statTables";
import { canCompare } from "@lib/lineups";
import PlayerTable from "@components/site/PlayerTable";
import PublicationExport from "@components/site/PublicationExport";
import SocialGraphic from "@components/site/SocialGraphic";
import LeagueImport from "@components/site/LeagueImport";
import { aliases } from "@lib/leagueImport";
import { leagueKey } from "@lib/leagueVault";
import { planReadiness } from "@lib/planReadiness";
import { blocker, ownerDataset } from "@lib/planFit";
import { graphAccess } from "@lib/graphqlWorkbench";
import { liveCap } from "@lib/liveAccess";
import { PlanPreview } from "@components/site/PlanFit";
import Workspace from "@components/site/Workspace";
import { themeScope } from "@lib/brandAccess";
import { ThemeScope } from "@components/site/ChartBrandEditor";
import { evidenceAccess } from "@lib/workspaceEvidence";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { trackActivity } from "@lib/activationServer";
import { auth } from "@lib/auth";

export const metadata = { title: "Data workspace", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function WorkspacePage({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  if (!signupEnabled()) notFound();
  const owner = (await auth())?.owner;
  const view = parseView(await searchParams);
  if (!owner) redirect("/signin?callbackUrl=" + encodeURIComponent(view ? viewPath(view) : "/workspace"));
  const usage = await ownerApi({ method: "GET", path: "/v1/me/usage", owner })
    .then(async (r) => r.ok ? r.json() : null).catch(() => null);
  if (usage?.owner !== owner || usage.metered !== true || typeof usage.tier !== "string" ||
      !Number.isSafeInteger(usage.used) || usage.used < 0 || typeof usage.label !== "string" ||
      !(usage.quota === null || (Number.isSafeInteger(usage.quota) && usage.quota >= 0)) ||
      !Array.isArray(usage.features) || !usage.features.every((f: unknown) => typeof f === "string")) {
    return <p role="alert" className="mx-auto max-w-3xl px-4 py-16">This workspace is unavailable. <Link className="underline" href="/account">Check your account</Link></p>;
  }
  trackActivity(owner, "visit", usage.tier);
  const leagueSecret = process.env.SDV_LEAGUE_IMPORT === "1" && canRank(usage.tier) ? process.env.NEXTAUTH_SECRET : undefined;
  const mapping = (() => {
    try { return leagueSecret ? aliases.parse(JSON.parse(process.env.SDV_PERMITTED_FANTASY_IDS ?? "[]")) : []; }
    catch { return []; }
  })();
  const {plans,ready}=await planReadiness();
  const plan=plans.find(t=>t.name===usage.tier);
  const developer = canCompare(usage.tier);
  const evidence = evidenceAccess(usage, owner);
  const hasQuota = usage.quota === null || usage.used < usage.quota;
  const theme = process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS === "1"
    ? themeScope(owner, usage, process.env.NEXTAUTH_SECRET, process.env.SDV_APPROVED_CHART_BRANDS) : null;
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pb-20">
      <PageHeader title="Data workspace">Browse available datasets and run queries against your monthly allowance.</PageHeader>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5">
        <strong className="text-xl">{usage.label} plan</strong>
        <span className="tabular-nums">{usage.used.toLocaleString("en-US")} of {usage.quota?.toLocaleString("en-US") ?? "unlimited"} calls used this month</span>
        <Link className="text-sm underline" href="/account">Manage account</Link>
      </div>
      <PlanPreview key={owner} plans={plans} ready={ready} current={usage.tier}/>
      <nav aria-label="Research tools" className="flex flex-wrap gap-x-6 gap-y-3 text-sm font-medium text-primary underline underline-offset-4">
        {process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS === "1" && usage.metered === true &&
          <><Link prefetch={false} href="/workspace/course">Basketball course pack</Link>
          <Link prefetch={false} href="/workspace/studies">Research and game studies</Link></>}
        <Link prefetch={false} href="/workspace/history">Historical reports</Link>
        {process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS === "1" && usage.metered === true && canRank(usage.tier) &&
          <Link prefetch={false} href="/workspace/team-identity">Team identity explorer</Link>}
        {developer && <>
          {process.env.SDV_REVISIONS === "1" && evidence === "available" && <Link prefetch={false} href="/workspace/revisions">Box score revisions</Link>}
          <Link prefetch={false} href="/workspace/sql">Advanced SQL</Link>
          <Link prefetch={false} href="/workspace/delivery">Delivery preview</Link>
        </>}
        {process.env.SDV_CLIENTS === "1" && evidence === "available" &&
          <Link prefetch={false} href="/workspace/toolkit">Developer toolkit</Link>}
        {canRank(usage.tier) && <>
          {process.env.NEXTAUTH_SECRET && <Link prefetch={false} href="/workspace/dashboard">Dashboard and watchlists</Link>}
          <Link prefetch={false} href="/workspace/finders">Football finders</Link>
          <Link prefetch={false} href="/workspace/form">Player form and shot splits</Link>
        </>}
        {liveCap(usage, owner)>0 && <Link prefetch={false} href="/workspace/live">{plan && !blocker(plan,"feed",ready) ? "Live feed console" : "Replay console"}</Link>}
        {graphAccess(usage,owner) && <Link prefetch={false} href="/workspace/graphql">{plan && !blocker(plan,"graphql",ready) ? "GraphQL workbench" : "GraphQL examples"}</Link>}
        {developer && <Link prefetch={false} href="/workspace/lineups">Basketball lineups</Link>}
        {hasQuota && ownerDataset(plan,"player_projections",ready,usage.features) &&
          <Link prefetch={false} href="/workspace/projections">Projection explorer</Link>}
        {hasQuota && ownerDataset(plan,"transfer_portal",ready,usage.features) &&
          <Link prefetch={false} href="/workspace/transfers">Basketball transfers</Link>}
      </nav>
      {process.env.SDV_PUBLISHING_TOOLS === "1" && canRank(usage.tier) && <SocialGraphic key={owner} />}
      {process.env.SDV_PUBLISHING_TOOLS === "1" && evidence === "available" && <PublicationExport key={owner} />}
      {process.env.SDV_CLIENTS === "1" && evidence === "available" &&
        <section className="space-y-2 rounded-xl border p-5">
          <h2 className="text-xl font-semibold">Schedule clients · mbb-demo-1</h2>
          <p>Download a typed client for the <Link className="underline" href="/data/tutorial">tutorial sandbox</Link>. Run schedule(send, 2025) with a trusted adapter that accepts the path, parameters and headers and returns a decoded sandbox page. TypeScript expects a promise.</p>
          <p>Each request reads three games. Scores can be missing. Credentials are optional at runtime. Leave them out for the demo.</p>
          <div className="flex flex-wrap gap-4 text-primary underline">
            {Object.entries({py:"Python 3.10+", R:"R", ts:"TypeScript"}).map(([ext, label]) =>
              <a download key={ext} href={"/api/account/clients?language=" + ext}>{label}</a>)}
          </div>
        </section>}
      {leagueSecret && <LeagueImport key={owner} scope={leagueKey(leagueSecret, owner)} mapping={mapping} developer={developer} />}
      <ThemeScope key={theme?.key} scope={theme}>
        <Workspace key={owner} bulk={developer && hasQuota && usage.features.includes("bulk_export")} chartStudio={canRank(usage.tier)} evidence={evidence} />
      </ThemeScope>
      {canRank(usage.tier) ? <PlayerTable defaultSeason={new Date().getUTCFullYear() - 1} initial={view} key={view ? viewPath(view) : "default"}/> :
        <p id="player-table" className="text-sm">Basketball player stat tables start on Hobby.</p>}
    </div>
  );
}
