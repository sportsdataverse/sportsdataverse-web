import PageHeader from "@components/site/PageHeader";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { samples, seasons, type Choices } from "@lib/teamBenchmarks";
import { matchStability, similarTeams, similarityProfiles } from "@lib/teamSimilarity";
import { sqlTeams } from "@lib/sqlTeams";
import { releaseLinks } from "@lib/qualityView";
import { license } from "@lib/publicData";

export const metadata = { title:"Similar NBA teams" };
const action = textLink + " inline-flex min-h-11 items-center";
const select = control + " min-h-11 min-w-0 max-sm:text-base";
const fmt = (n:number) => Number(n.toFixed(3)).toFixed(3);

export default async function SimilarPage({ searchParams }: { searchParams: Promise<Choices> }) {
  const report = similarTeams(await searchParams);
  if (!report) return <div className="mx-auto max-w-5xl space-y-5 px-4">
    <PageHeader title="Similar NBA teams">Choose the listed settings and an eligible comparison team.</PageHeader>
    <a className={action} href="/data/similar">Reset search</a>
  </div>;
  const { anchor, candidates, rows, detail, profile, label, distance, own, link } = report;
  const { year, min, focus, selected } = anchor;
  const match = sqlTeams.find(t => t.code === detail?.code);
  const parts = detail?.parts.slice().sort((a,b) => Math.abs(b.gap) - Math.abs(a.gap));
  const search = detail && link({match:detail.code});
  const otherYear = candidates.year;
  const checks = matchStability(report);
  const ranks = checks.map(c => c.rank);

  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Similar NBA teams">Find teams with a similar statistical profile relative to their own season.</PageHeader>
    <form key={link()} action="/data/similar#results" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid min-w-0 gap-1">Reference team
        <select className={select} name="team" defaultValue={focus.code}>
          {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Reference season
        <select className={select} name="season" defaultValue={year}>{seasons.map(y => <option key={y}>{y}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Search season
        <select className={select} name="compare" defaultValue={otherYear}>{seasons.map(y => <option key={y}>{y}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Profile
        <select className={select} name="profile" defaultValue={profile}>
          {similarityProfiles.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Distance
        <select className={select} name="distance" defaultValue={distance}>
          <option value="rms">Root mean square</option><option value="mean">Mean absolute gap</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Minimum games
        <select className={select} name="min" defaultValue={min}>{samples.map(n => <option key={n}>{n}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Same team in another year
        <select className={select} name="own" defaultValue={own}>
          <option value="exclude">Exclude</option><option value="include">Include</option>
        </select>
      </label>
      <button className={buttonVariants({className:"min-h-11"})}>Find matches</button>
      <a className={action} href="/data/similar">Reset search</a>
    </form>
    <section id="results" tabIndex={-1} className={panel + " scroll-mt-24 tabular-nums"}>
      <h2 className="text-2xl font-bold">{year} {focus.name} · {label}</h2>
      {(year === 2026 || otherYear === 2026) && <p className="border-l-2 border-primary pl-3">The 2026 source reports 4 to 82 games per team.
        Short samples can distort matches. <a className={textLink} href={link({min:"82"}) + "#results"}>Require 82 games</a></p>}
      {!selected && <p>The reference team falls below the minimum.
        {" "}<a className={textLink} href={link({min:"1"}) + "#results"}>Include shorter samples</a></p>}
      {selected && detail && parts && match && search && <>
        <p>{rows.length} matches in {otherYear} · At least {min} {min === "1" ? "game" : "games"} each. Smaller distances mean closer profiles.</p>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-xl font-bold">#{detail.rank} · {match.name}</h3>
            <p>Distance {fmt(detail.score)} · {focus.code} {selected.games} games · {detail.code} {detail.games} games</p>
            <p>Largest gap · {parts[0].label}</p>
            <a className={action} href={link({team:detail.code, season:String(otherYear), compare:String(year), match:focus.code}) + "#results"}>Reverse this pair</a>
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold">Closest five in {otherYear}</h3>
            <SquareSeries label="team" metric="Distance" rows={rows.slice(0,5).map(r => ({team:r.code, Distance:Number(fmt(r.score))}))}/>
          </div>
        </div>
        <table className="w-full text-right text-sm max-sm:text-xs">
          <caption className="pb-2 text-left">Published values and standardized gap · {otherYear} {detail.code} minus {year} {focus.code}</caption>
          <thead><tr><th scope="col" className="text-left">Measure</th>
            <th scope="col">{year}<br/>{focus.code}</th><th scope="col">{otherYear}<br/>{detail.code}</th><th scope="col">Gap</th>
          </tr></thead>
          <tbody>{parts.map(p => <tr className="border-t" key={p.metric}>
            <th scope="row" className="max-w-28 py-2 pr-1 text-left">{p.label}</th>
            <td>{p.start.raw.toFixed(p.digits)}</td><td>{p.end.raw.toFixed(p.digits)}</td><td>{fmt(p.gap)}</td>
          </tr>)}</tbody>
        </table>
        <section id="stability" className="scroll-mt-24 space-y-2 border-y py-3 text-sm">
          <h3 className="text-lg font-bold">How stable is this match?</h3>
          <p>Drop one measure at a time. Each check keeps the same {rows.length} teams and distance method.
            Smaller distances are closer. Ranks include exact ties.</p>
          <p>{detail.code} · Original rank {detail.rank} · Revised ranks {Math.min(...ranks)}–{Math.max(...ranks)} ·
            {" "}Closest in {checks.filter(s => s.rank === 1).length} of {checks.length} checks</p>
          <ol className="divide-y">
            {checks.map(s => <li key={s.metric} className="py-2">
              <b>Without {s.label}</b> · {detail.code} rank {s.rank} · Distance {fmt(s.score)}<br />
              Closest at {fmt(s.lowest)} · {s.leaders.map(team =>
                <a key={team} className={action + " mr-3"} href={link({ match:team }) + "#stability"}>{team}</a>)}
              <p>{s.stayed} of {rows.filter(r => r.rank <= 5).length} original top-five teams still rank in the top five.</p>
            </li>)}
          </ol>
          <p>Choose a team to inspect it under the original profile.</p>
          <a className={action} download href={search.replace("?", "/table.csv?") + "&detail=stability"}>Download match checks (CSV)</a>
        </section>
        <details className="space-y-2 text-sm">
          <summary className="cursor-pointer py-3 font-semibold">How the distance works</summary>
          <p>For each measure, subtract that season’s eligible team mean and divide by its population standard deviation.
            This uses all {anchor.rows.length} reference and {candidates.rows.length} search teams before excluding any self-match.
            The gap compares these standardized values. Positive means higher on that scale.</p>
          <p>{distance === "rms" ? "Square the gaps, average them and take the square root. This emphasizes larger differences."
            : "Average the absolute gaps so each difference contributes linearly."} Each measure gets equal weight.
            Related measures may emphasize the same skill. A close match says little about future outcomes.</p>
          <a className={action} href={link({distance:distance === "rms" ? "mean" : "rms",match:detail.code}) + "#results"}>
            {distance === "rms" ? "Try mean absolute gap" : "Try root mean square"}</a>
        </details>
        <div className="flex flex-wrap gap-x-5 text-sm">
          <a className={action} href={search + "#results"}>Link to match</a>
          <a className={action} download href={search.replace("?", "/table.csv?")}>Download {rows.length} matches (CSV)</a>
          {[...new Set([year,otherYear])].map(y => <a className={action} key={y}
            href={releaseLinks({slug:"nba-team-stats",year:y}).path}>Verify {y} CSV</a>)}
        </div>
        <table className="w-full text-right text-sm max-sm:text-xs">
          <caption className="pb-2 text-left">Choose a code to inspect a match. Exact ties share a place before rounding.</caption>
          <thead><tr>{["Rank","Team","Games","Distance"].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{rows.map(r => <tr className={"border-t" + (detail === r ? " bg-muted font-bold" : "")} key={r.code}>
            <td>{r.rank}</td><th scope="row"><a className={action} aria-current={detail === r ? "true" : undefined}
              href={link({match:r.code}) + "#results"}>{r.code}</a></th>
            <td>{r.games}</td><td>{fmt(r.score)}</td>
          </tr>)}</tbody>
        </table>
        <a className={action} href={license}>ESPN via SportsDataverse · CC BY 4.0</a>
      </>}
    </section>
  </div>;
}
