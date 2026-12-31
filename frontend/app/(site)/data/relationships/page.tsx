import { studies } from "@lib/relationshipStudies";
import Uncertainty from "./Uncertainty";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import PageHeader from "@components/site/PageHeader";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { metrics, samples, seasons, type Choices } from "@lib/teamBenchmarks";
import { relationships, relationshipSensitivity } from "@lib/teamRelationships";
import { sqlTeams } from "@lib/sqlTeams";
import { releaseLinks } from "@lib/qualityView";
import { license } from "@lib/publicData";

export const metadata = { title: "NBA metric relationships" };
const action = textLink + " inline-flex min-h-11 items-center";
const select = control + " min-h-11 min-w-0 max-sm:text-base";
const coefficient = (value: number | null) => value === null ? "Undefined" : Number(value.toFixed(3)).toFixed(3);
type Report = NonNullable<ReturnType<typeof relationships>>;

function Scatter({ report }: { report: Report }) {
  const { horizontal, vertical, selected, rows } = report;
  const xs = rows.map(p => p.x), ys = rows.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs), bottom = Math.min(...ys), top = Math.max(...ys);
  const x = (n:number) => 90 + 236 * (n - left) / (right - left || 1);
  const y = (n:number) => 215 - 190 * (n - bottom) / (top - bottom || 1);

  return <figure className="min-w-0">
    <figcaption className="font-semibold">Y · {vertical.label}</figcaption>
    <svg role="img" aria-label={vertical.label + " against " + horizontal.label + " for " + rows.length + " teams"}
      viewBox="0 0 366 264" width="100%" className="text-[16px]">
      <g fill="currentColor">
        <text x="74" y="31" textAnchor="end">{top.toFixed(vertical.digits)}</text>
        <text x="74" y="221" textAnchor="end">{bottom.toFixed(vertical.digits)}</text>
        <text x="90" y="253" textAnchor="middle">{left.toFixed(horizontal.digits)}</text>
        <text x="326" y="253" textAnchor="middle">{right.toFixed(horizontal.digits)}</text>
      </g>
      <path d="M80 15V225H336" fill="none" stroke="currentColor"/>
      <g stroke="currentColor" strokeDasharray="5 4" opacity=".6">
        <line x1="80" x2="336" y1={y(vertical.median)} y2={y(vertical.median)}/>
        <line y1="15" y2="225" x1={x(horizontal.median)} x2={x(horizontal.median)}/>
      </g>
      {rows.map(p => <path key={p.code} d={squarePath(9)} className="fill-primary" opacity=".85"
        transform={"translate(" + x(p.x) + " " + y(p.y) + ")"}>
        <title>{p.code + " · " + p.x.toFixed(horizontal.digits) + ", " + p.y.toFixed(vertical.digits)}</title>
      </path>)}
      {selected && <path d={squarePath(16)} stroke="currentColor" strokeWidth="2" fill="none"
        transform={"translate(" + x(selected.x) + " " + y(selected.y) + ")"}/>}
    </svg>
    <p className="text-center font-semibold">X · {horizontal.label}</p>
    <p className="mt-3 text-sm">Dashed lines mark team medians. Each square represents one team.
      {selected && " The outline marks " + selected.code + "."} Some squares overlap.</p>
  </figure>;
}

export default async function RelationshipsPage({ searchParams }: { searchParams: Promise<Choices> }) {
  const report = relationships(await searchParams);
  if (!report) return <div className="mx-auto max-w-5xl space-y-5 px-4">
    <PageHeader title="NBA metric relationships">Choose two different measures and a listed season, minimum and team.</PageHeader>
    <a className={action} href="/data/relationships">Reset comparison</a>
  </div>;
  const { horizontal, vertical, selected, rows, summary, strongest, link } = report;
  const { year, min, focus } = horizontal;
  const { groups, singles } = relationshipSensitivity(report);
  const focused = singles.find(row => row.first === focus.code);
  const axes = [["x", horizontal], ["y", vertical]] as const;
  const release = releaseLinks({slug:"nba-team-stats",year});
  const entry = (code:string) => link({team:code}) + "#results";
  const reboundPair = [horizontal.key,vertical.key].includes("avgRebounds") && [horizontal.key,vertical.key].includes("totalRebounds");

  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="NBA metric relationships">Explore how two measures vary across teams in one season.</PageHeader>
    <form key={link()} action="/data/relationships#results" className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {axes.map(([id,axis]) => <label key={id} className="grid min-w-0 gap-1">{id.toUpperCase()} measure
        <select className={select} name={id} defaultValue={axis.key}>
          {metrics.map(([key,name]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </label>)}
      <label className="grid min-w-0 gap-1">Season ending
        <select className={select} name="season" defaultValue={year}>{seasons.map(y => <option key={y}>{y}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Minimum games
        <select className={select} name="min" defaultValue={min}>{samples.map(n => <option key={n}>{n}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Focus team
        <select className={select} name="team" defaultValue={focus.code}>
          {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>
      <button className={buttonVariants({className:"min-h-11"})}>Plot teams</button>
    </form>
    <section id="results" tabIndex={-1} className={panel + " scroll-mt-24 tabular-nums"}>
      <h2 className="text-2xl font-bold">{year} · {rows.length} of 30 teams</h2>
      {year === 2026 && <p className="border-l-2 border-primary pl-3">The 2026 source reports 4 to 82 games per team.
        Short samples can distort the relationship, especially with totals.
        {" "}<a className={textLink} href={link({min:"82"}) + "#results"}>Use 82 games</a></p>}
      {reboundPair && <p className="border-l-2 border-primary pl-3">These measures share a numerator.
        Rebounds per game divides total rebounds by games played, so the two are mechanically related.</p>}
      <div className="grid gap-5 md:grid-cols-2">
        <Scatter report={report}/>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <p>Pearson r<strong className="block text-2xl">{coefficient(summary.pearson)}</strong></p>
            <p>Spearman ρ<strong className="block text-2xl">{coefficient(summary.spearman)}</strong></p>
          </div>
          <p className="text-sm">Pearson uses values. Spearman uses ranks, averaging ties. Both range from −1 to 1.
            Positive values indicate that larger X tends to accompany larger Y. Each team has equal weight.</p>
          <h3 className="text-lg font-bold">{focus.name}</h3>
          {selected ? <>
            <p>{selected.games} games · Pearson r without {focus.code} {coefficient(selected.without)}</p>
            {axes.map(([id,axis]) => <p key={id}>
              <a className={textLink} href={axis.link() + "#results"}>{axis.label}</a>
              {" "}{selected[id].toFixed(axis.digits)} · Median {axis.median.toFixed(axis.digits)}
            </p>)}
          </> : <p>Below the minimum. <a className={textLink} href={link({min:"1"}) + "#results"}>Include shorter samples</a></p>}
          {strongest && <p>Largest absolute change in r when removing one team
            {" "}<a className={textLink} href={entry(strongest.code)}>{strongest.code} · {coefficient(strongest.influence)}</a></p>}
        </div>
      </div>
      <Uncertainty key={link()} choices={studies(report)}/>
      <section id="sensitivity" className="space-y-2 text-sm tabular-nums">
        <h3 className="text-lg font-bold">How much do individual teams matter?</h3>
        <p>Remove one team or a pair, then recalculate values and ranks. Ranges cover defined comparisons.
          Reversals cross zero. They exclude moves to or from zero. This is a sensitivity check, not a confidence interval.</p>
        {focused && <p>Without {focus.code} · Spearman ρ {coefficient(focused.spearman_after)}</p>}
        {groups.map((group, i) => <details key={i}>
          <summary className="cursor-pointer py-3 font-semibold">{i ? "Remove two teams" : "Remove one team"} · {group[0].total} scenarios</summary>
          {group.map(({ method, low, high, reversed, valid, largest }) => <div key={method} className="border-t py-3">
            <strong>{method === "pearson" ? "Pearson r" : "Spearman ρ"}</strong>
            <p>Range {coefficient(low)} to {coefficient(high)} · Defined {valid} · Reversals {reversed}</p>
            {largest && <>
              <p>Largest absolute shift · Without {[largest.first, largest.second].filter(Boolean).join(" and ")}
                {" "}· Value {coefficient(largest.value)} · Change {coefficient(largest.change)}</p>
              <div className="flex flex-wrap gap-x-4">
                {[largest.first, largest.second].map(code => code &&
                  <a className={action} key={code} href={entry(code)}>Focus on {code}</a>)}
              </div>
            </>}
          </div>)}
        </details>)}
        <a className={action} download href={link().replace("?", "/table.csv?") + "&detail=sensitivity"}>Save sensitivity checks (CSV)</a>
      </section>
      <p>These are descriptive associations. Shared inputs, pace and small samples can drive them.
        They do not establish cause or predict an individual game.</p>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={action} href={link({x:vertical.key,y:horizontal.key}) + "#results"}>Swap axes</a>
        <a className={action} href={"/data/similar?" + new URLSearchParams({season:String(year),team:focus.code,min})}>Find similar teams</a>
        <a className={action} href={link() + "#results"}>Link to study</a>
        <a className={action} href="/data/relationships">Reset comparison</a>
        <a className={action} download href={link().replace("?", "/table.csv?")}>Download {rows.length} teams (CSV)</a>
        <a className={action} download={"nba-relationships-" + year + ".json"}
          href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(summary,null,2))}>Download summary (JSON)</a>
      </div>
      <table className="w-full text-right text-sm max-sm:text-xs">
        <caption className="pb-3 text-left">Choose a team to highlight it. The last column omits that team when computing Pearson r.</caption>
        <thead><tr>{["Team","Games","X","Y","r without"].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr className={"border-t" + (r === selected ? " bg-muted font-bold" : "")} key={r.code}>
          <th scope="row"><a className={action} href={entry(r.code)} aria-current={r === selected ? "true" : undefined}>{r.code}</a></th>
          <td>{r.games}</td><td>{r.x.toFixed(horizontal.digits)}</td><td>{r.y.toFixed(vertical.digits)}</td><td>{coefficient(r.without)}</td>
        </tr>)}</tbody>
      </table>
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={action} href={release.path}>Verify release CSV</a>
        <a className={action} href={release.catalog}>Field definitions</a>
        <a className={action} href={license}>ESPN via SportsDataverse · CC BY 4.0</a>
      </div>
    </section>
  </div>;
}
