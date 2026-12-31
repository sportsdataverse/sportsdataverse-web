import { buttonVariants } from "@components/ui/buttonVariants";
import { guideSeasons, matchupPlan, type GuideSearch } from "@lib/matchupPlan";
import { sqlTeams } from "@lib/sqlTeams";
import Link from "next/link";
import PublicDataPage, { control, panel, textLink } from "@components/site/PublicDataPage";
import { signupEnabled } from "@lib/accountApi";
import { audience } from "@lib/flags";
import { guideExamples, matchupStart } from "@lib/publicGuide";
import ContractBrowser from "@components/site/ContractBrowser";
import { selectContract, type ContractSearch } from "@lib/publicContract";

export const dynamic = "force-dynamic";
export const metadata = { title: "SportsDataverse and Game on Paper" };

const action = textLink + " inline-flex min-h-11 items-center [overflow-wrap:anywhere]";
const select = control + " min-h-11 min-w-0 max-sm:text-base";

function MatchupGuide({ search }: { search: GuideSearch }) {
  const plan = matchupPlan(search);
  return <section className={panel} aria-labelledby="compare">
    <h2 id="compare" tabIndex={-1} className="scroll-mt-24 text-xl font-bold">Compare two NBA teams</h2>
    <p className="text-sm">Build a research checklist from public season files. No account or API key required.</p>
    <form method="get" action="/data/guide#matchup" key={plan?.path ?? "invalid"}
      className="grid items-end gap-3 md:grid-cols-[1fr_1fr_8rem_auto]">
      {(["team", "opponent"] as const).map(key => <label key={key} className="grid min-w-0 gap-1 text-sm font-medium">
        {key === "team" ? "Team" : "Opponent"}
        <select name={key} className={select} defaultValue={plan?.[key] ?? ""} required>
          <option value="" disabled>Choose a team</option>
          {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>)}
      <label className="grid min-w-0 gap-1 text-sm font-medium">Season ending
        <select name="season" className={select} defaultValue={plan?.year ?? guideSeasons[0]}>
          {guideSeasons.map(year => <option key={year}>{year}</option>)}
        </select>
      </label>
      <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Build checklist</button>
    </form>
    <div id="matchup" tabIndex={-1} className="scroll-mt-24 space-y-3 border-t pt-4">
      {plan ? <>
        <h3 className="text-lg font-bold">{plan.title}</h3>
        <ol className="space-y-2 text-sm">
          {[
            { title: "1. Review scores", detail: "Game logs include playoffs when available.", links: plan.games },
            { title: "2. Compare season stats", detail: "Choose a query and run it locally. The stats cover games beyond this matchup.", links: plan.stats, note: plan.note },
            { title: "3. Check the sources", detail: "Match each CSV to its published checksum.", links: plan.checks },
          ].map(step => <li key={step.title}>
            <h4 className="font-semibold">{step.title}</h4>
            <p className="text-muted-foreground">{step.detail}</p>
            {step.note && <p className="mt-1 border-l-2 border-primary pl-3">{step.note}</p>}
            <div className="flex flex-wrap gap-x-5">{step.links.map(l =>
              <a key={l.name} className={action} href={l.href}>{l.name}</a>)}</div>
          </li>)}
        </ol>
        <div className="flex flex-wrap gap-x-5 border-t pt-2 text-sm">
          <a className={action} href={plan.path}>Link to this checklist</a>
          <a className={action} download={`sdv-${plan.team}-${plan.opponent}-${plan.year}.md`}
            href={"data:text/markdown;charset=utf-8," + encodeURIComponent(plan.notes)}>Download checklist (Markdown)</a>
        </div>
      </> : <p role="alert">Choose two different teams and a listed season. <a href={matchupStart} className={action}>Reset example</a></p>}
    </div>
  </section>;
}

export default async function GuidePage({ searchParams }: { searchParams: Promise<GuideSearch & ContractSearch> }) {
  const search = await searchParams;
  const contract = selectContract(search);
  const comparing = search.team !== undefined || search.opponent !== undefined || search.season !== undefined;
  const examples = guideExamples(signupEnabled(), comparing);
  return <PublicDataPage current="guide" title="Which product fits?"
    intro="Game on Paper is for reading game analysis. SportsDataverse gives you data and tools to build your own. Each subscription is separate.">
    {comparing && <MatchupGuide search={search}/>}
    <section className="grid gap-5 md:grid-cols-2">
      <article className={panel}>
        <h2 className="text-xl font-bold">Game on Paper</h2>
        <p>Follow a college football game. See how a drive changed win probability or where a team gained expected points.</p>
        <a href="https://gameonpaper.com/cfb" className={textLink}>Open college football games</a>
      </article>
      <article className={panel}>
        <h2 className="text-xl font-bold">SportsDataverse</h2>
        <p>Start with public season files. For repeatable data workflows, consider Developer for scheduled scripts,
          historical queries and season exports.</p>
        <div className="flex flex-wrap gap-x-5 text-sm">
          <a className={action} href={comparing ? "#compare" : matchupStart}>Compare NBA teams</a>
          <a className={action} href="/data/research">Plan an NBA study</a>
          <Link prefetch={false} className={action} href="/data/tutorial">Build your first historical query</Link>
          <a className={action} href="#contract">Compare API contracts</a>
        </div>
      </article>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose a task</h2>
      <ul className="divide-y">{examples.map(item => <li key={item.name}
        className="grid items-center gap-2 py-4 md:grid-cols-[11rem_1fr_14rem]">
        <strong>{item.name}</strong>
        <span className="text-sm">{item.workflow}</span>
        {item.href ? <Link prefetch={false} className={textLink + " text-sm md:text-right"} href={item.href}>{item.label}</Link> :
          <span className="text-sm text-muted-foreground md:text-right">{item.label}</span>}
      </li>)}</ul>
    </section>
    <ContractBrowser key={contract?.snapshot.revision + ":" + contract?.read.id} initial={contract} />
    <section className={panel}>
      <h2 className="text-xl font-bold">What access includes</h2>
      <p><Link prefetch={false} href="/data/releases" className={textLink}>Open packages and releases</Link> work without a subscription.
        The Free API option supports small historical reads. Academic offers a larger allowance for eligible researchers.</p>
      <p>Data packs and the AI kit are planned one-time purchases with separate licenses.
        Previews and planned tools are excluded from purchase benefits. A Game on Paper subscription does not include Data API access.</p>
      <p>API plans do not grant redistribution rights. Get separate permission before redistributing API data.
        Public files follow their published licenses.</p>
      {audience("pricing").everyone && <Link className={textLink} href="/pricing">Compare API plans</Link>}
    </section>
  </PublicDataPage>;
}
