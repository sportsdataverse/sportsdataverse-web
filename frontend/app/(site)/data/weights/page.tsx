import PageHeader from "@components/site/PageHeader";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { metrics, samples, seasons, type Choices } from "@lib/teamBenchmarks";
import { teamWeights, levels, presets, weightSteps } from "@lib/teamWeights";
import { sqlTeams } from "@lib/sqlTeams";
import { releaseLinks } from "@lib/qualityView";
import { license } from "@lib/publicData";

export const metadata = { title:"Weighted NBA rankings" };
const action = textLink + " inline-flex min-h-11 items-center";
const select = control + " min-h-11 min-w-0 max-sm:text-base";
const signed = (n:number) => (n > 0 ? "+" : "") + n;

export default async function WeightsPage({ searchParams }: { searchParams: Promise<Choices> }) {
  const result = teamWeights(await searchParams);
  if (!result) return <div className="mx-auto max-w-5xl space-y-5 px-4">
    <PageHeader title="Weighted NBA rankings">Choose a listed team, season and game minimum.
      Give at least one measure a nonzero weight from −5 to 5.</PageHeader>
    <a className={action} href="/data/weights">Reset ranking</a>
  </div>;
  const { population, weights, rows, selected, total, link, equal, count } = result;
  const { year, min, focus } = population;
  const checks = weightSteps(result);
  const ranks = checks.map(s => s.rank);
  const release = releaseLinks({slug:"nba-team-stats",year});

  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="Weighted NBA rankings">Choose what to reward and see how the standings change when you adjust the weights.</PageHeader>
    <div className="flex flex-wrap items-center gap-x-5 text-sm">
      <span className="font-bold">Start with a preset</span>
      {presets.map(p => <a key={p.name} className={action} href={link(p.weights)}>{p.name}</a>)}
    </div>
    <form className="space-y-4" key={link()} action="/data/weights#results">
      <div className="grid items-end gap-3 sm:grid-cols-3">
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
      </div>
      <fieldset className="min-w-0 space-y-3">
        <legend className="text-xl font-semibold">Measure weights</legend>
        <p className="text-sm">Positive weights reward higher values. Negative weights reward lower values.
          Turn off measures with zero. Keep at least one active.</p>
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map(([key,name]) => <label className="grid min-w-0 gap-1" key={key}>{name}
            <select className={select} name={key} defaultValue={weights[key] ?? 0}>
              {levels.map(n => <option key={n} value={n}>{!n ? "Off" : signed(n) + (n > 0 ? " · Higher" : " · Lower")}</option>)}
            </select>
          </label>)}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-x-5">
        <button className={buttonVariants({className:"min-h-11"})}>Calculate scores</button>
        <a className={action} href="/data/weights">Reset ranking</a>
      </div>
    </form>
    <section id="results" tabIndex={-1} className={panel + " scroll-mt-24 tabular-nums"}>
      <h2 className="text-2xl font-bold">{year} · {rows.length} qualifying teams</h2>
      <p>{count} active {count === 1 ? "measure" : "measures"} · {total} weight units · At least {min} {min === "1" ? "game" : "games"}</p>
      {year === 2026 && <p className="border-l-2 border-primary pl-3">The 2026 source reports 4 to 82 games per team.
        Short samples can distort rankings, especially totals. <a className={textLink} href={link(weights,{min:"82"}) + "#results"}>Use 82 games</a></p>}
      {((weights.avgRebounds && weights.totalRebounds) || (weights.assistTurnoverRatio && (weights.avgAssists || weights.avgTurnovers))) ?
        <p className="border-l-2 border-primary pl-3">Some active measures share inputs. Counting both a total and a rate or a ratio and its components can amplify one skill.</p> : null}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-xl font-bold">{focus.name}</h3>
          {selected ? <>
            <p className="text-2xl font-bold">Rank {selected.rank} · {selected.score.toFixed(2)} / 100</p>
            <p>{selected.games} games · Equal weights rank {selected.equalRank} · Places gained {signed(selected.shift)}</p>
          </> : <p>Below the minimum. <a className={textLink} href={link(weights,{min:"1"}) + "#results"}>Include shorter samples</a></p>}
          <a className={action} href={link(equal) + "#results"}>Apply equal weights</a>
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold">Top five teams</h3>
          <SquareSeries label="team" metric="Score" rows={rows.slice(0,5).map(r => ({ team:r.code, Score:Number(r.score.toFixed(2)) }))}/>
        </div>
      </div>
      {selected && <>
        <h3 className="text-xl font-bold">Score breakdown · {focus.code}</h3>
        <p className="text-sm">Each card shows the score contribution and the team’s rank if you omit that measure.
          Select a measure to inspect the source ranking.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {selected.parts.map(p => <div key={p.metric} className="min-w-0 rounded-lg border p-3 text-sm">
            <a className={action} href={p.link + "#results"}>{p.label}</a>
            <p>Value {p.value.toFixed(p.digits)} · Weight {signed(p.weight)}</p>
            <p>Percentile {p.percentile.toFixed(1)} · {p.points.toFixed(2)} points</p>
            {p.without === null ? <p>Only active measure</p> :
              <a className={action} href={link({...weights,[p.metric]:0}) + "#results"}>Without this · Rank {p.without}</a>}
          </div>)}
        </div>
      </>}
      <details className="space-y-2 text-sm">
        <summary className="cursor-pointer py-3 font-semibold">How to read the scores</summary>
        <p>For each measure, the least favored value scores 0 and the most favored scores 100 before ties.
          Tied teams split the occupied percentile positions. Multiply each percentile by the weight magnitude and divide the sum by total weight units.</p>
        <p>Equal weights give every active measure one unit in the same direction.
          Places gained means equal-weight rank minus custom rank. Exact score ties share rank before rounding.
          These scores reflect your preferences and the eligible sample. They cannot predict wins.</p>
      </details>
      {selected && <section id="steps" className="space-y-2 border-y py-3 text-sm">
        <h3 className="text-lg font-bold">Change one weight by one step</h3>
        <p>Each check adjusts one active weight, keeping its direction and a magnitude of 1–5.
          Checks with more teams changing rank appear first. Gains compare with your current weights.</p>
        <p>{selected.code} · Current rank {selected.rank} · Revised ranks {Math.min(...ranks)}–{Math.max(...ranks)} ·
          {" "}Unchanged in {checks.filter(s => !s.change).length} of {checks.length} checks</p>
        <details>
          <summary className="cursor-pointer py-3 font-semibold">Inspect and apply a change</summary>
          <ol className="divide-y">{checks.map(s => <li className="py-2" key={s.url}>
            <a className={action} href={s.url}>{s.label} · {signed(s.weight)} → {signed(s.next)}</a>
            <p>{selected.code} rank {s.rank} · Places gained {signed(s.change)} · Score {s.score.toFixed(2)}</p>
            <p>Teams changing rank · {s.moved} of {rows.length} · First place · {s.leaders.join(", ")}</p>
          </li>)}</ol>
        </details>
        <a className={action} download href={link().replace("?", "/table.csv?") + "&detail=steps"}>Download weight changes (CSV)</a>
      </section>}
      <div className="flex flex-wrap gap-x-5 text-sm">
        <a className={action} href={link() + "#results"}>Link to ranking</a>
        <a className={action} download href={link().replace("?", "/table.csv?")}>Download {rows.length} teams (CSV)</a>
        <a className={action} href={release.path}>Verify season CSV</a>
        <a className={action} href={release.catalog}>Field definitions</a>
      </div>
      <table className="w-full text-right text-sm max-sm:text-xs">
        <caption className="pb-2 text-left">Choose a team code to see its breakdown. Gain compares ranks against equal weights.</caption>
        <thead><tr>{["Rank","Team","Games","Score","Gain"].map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r => <tr className={"border-t" + (r === selected ? " bg-muted font-bold" : "")} key={r.code}>
          <td>{r.rank}</td><th scope="row"><a className={action} aria-current={r === selected ? "true" : undefined}
            href={link(weights,{team:r.code}) + "#results"}>{r.code}</a></th>
          <td>{r.games}</td><td>{r.score.toFixed(2)}</td><td>{signed(r.shift)}</td>
        </tr>)}</tbody>
      </table>
      <a className={action} href={license}>ESPN via SportsDataverse · CC BY 4.0</a>
    </section>
  </div>;
}
