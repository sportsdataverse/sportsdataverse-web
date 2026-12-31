import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { sqlTeams } from "@lib/sqlTeams";
import { columns, matrixFilters, teamMatrix, type MatrixSearch } from "@lib/teamMatrix";

export const metadata = { title: "NBA matchup matrix" };
const field = control + " min-w-0 min-h-11 max-sm:text-base";
const link = textLink + " inline-flex min-h-11 items-center";
const labels = { season: "Season ending", sample: "Games", min: "Minimum meetings", show: "Cell value" };
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 2 });
type Report = NonNullable<ReturnType<typeof teamMatrix>>;
function value(c: Report["cell"], show: string) {
  if (!c.count) return "–";
  if (!c.result) return "(" + c.count + ")";
  if (show === "Games") return c.count;
  if (show === "Mean margin") return signed.format(c.margin!);
  return [c.wins, c.losses, c.ties].join("–");
}

function Results({ report }: { report: Report }) {
  const { filters, cutoff, focus, opponent, query, rows, group, cell, source, ranked } = report;
  const { team, other, sample, show } = filters;
  const { influence } = report;
  const href = (patch: Partial<typeof filters>, hash = "results") => "/data/matrix?" + query(patch) + "#" + hash;
  const reverse = sample === "Home" ? "Away" : sample === "Away" ? "Home" : sample;
  return <section id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
    <h2 className="text-xl font-bold">{focus.name} vs {opponent.name}</h2>
    <p>{sample} · Through {cutoff} · {cell.result ?? (cell.count ? "Below minimum" : "No meetings")}</p>
    <div className="flex flex-wrap gap-x-5">
      <a className={link} href={href({})}>Link to this view</a>
      <a className={link} href={href({ team: other, other: team, sample: reverse })}>Reverse perspective</a>
      <a className={link} href="#grid">Jump to matrix</a>
    </div>
    <section className={panel}>
      <h3 className="text-lg font-bold">{team} · {focus.rank ? "Rank " + focus.rank : "Unranked"} · {focus.qualified.length} qualifying opponents</h3>
      <p>Ahead {focus.ahead} · Even {focus.even} · Behind {focus.behind} · Net {signed.format(focus.net)}</p>
      {!cell.count ? <a className={link} href={href({ sample: "All", through: "", min: "1" })}>Try the full season</a> : <>
        <p>Against {other} · {cell.wins} wins · {cell.losses} losses · {cell.ties} ties · Mean margin {signed.format(cell.margin!)}</p>
        <details>
          <summary className="cursor-pointer py-3">Inspect meetings ({cell.count})</summary>
          <SquareSeries label="date" metric="Margin" rows={cell.meetings.map(g =>
            ({ date: g.date, Margin: g.scored - g.allowed }))}/>
          <ol>{cell.meetings.map(g => <li key={g.ref}>
            <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>{g.date} · {g.side} · {team} {g.scored}–{g.allowed} {other}</a>
          </li>)}</ol>
        </details>
        <a className={link} download href={"/data/matrix/results.csv?" + query({}) + "&detail=games"}>Download meetings CSV</a>
      </>}
    </section>
    <section className={panel} aria-label="Opponent influence">
      <h3 className="text-lg font-bold">How much does one matchup change {team}’s rank?</h3>
      {!influence.rows.length ? <p>No qualifying opponents. Try a lower minimum or a later date.</p> : <>
        <p>{influence.games} qualifying games · Average point margin {signed.format(influence.margin!)} ·
          {influence.best ? " Rank without one matchup " + influence.best + " to " + influence.worst : " Removing the only matchup leaves no rank"}</p>
        <p>Each scenario leaves out one pairing for both teams, applying the same venue filter to each.
          Shared ranks count only teams strictly ahead. Average margins weight games equally, not opponents.</p>
        <a className={link} download href={"/data/matrix/results.csv?" + query() + "&detail=influence"}>Download opponent influence CSV</a>
        <ol className="max-h-96 divide-y overflow-y-auto" tabIndex={0} aria-label="Largest rank changes first">
          {influence.rows.map(r => <li key={r.opponent} className="grid gap-1 py-2 sm:grid-cols-2">
            <div>
              <a className={link} href={href({ other: r.opponent })}>Inspect {r.opponent} meetings</a>
              <p>Games removed {r.gamesRemoved} · Net contribution {signed.format(r.contribution)} · Points {signed.format(r.difference)}</p>
              {r.oppositeSigns && <strong>Record and point difference disagree</strong>}
            </div>
            <div className="self-center">
              {r.rankLeft ? <>
                <strong>Rank {r.rankLeft} · Places gained {signed.format(r.placesGained!)}</strong>
                <p>Games left {r.gamesLeft} · Net {signed.format(r.netLeft!)} · Average margin {signed.format(r.marginLeft!)}</p>
              </> : <strong>No games left to rank</strong>}
            </div>
          </li>)}
        </ol>
      </>}
    </section>
    <section id="grid" tabIndex={-1} className="scroll-mt-24 space-y-3">
      <h3 className="text-lg font-bold">Matchup matrix · {ranked} ranked teams</h3>
      <p>Rank by opponents led minus opponents trailed, with shared ranks for equal totals. Each qualifying opponent
        counts once. Home and away are from the row team’s perspective. Select any matchup for its games.</p>
      <p>Record shows wins–losses–ties. A dash means no meetings. Parentheses show games below the minimum.
        Every margin uses points scored minus points allowed.</p>
      <nav aria-label="Opponent columns" className="flex flex-wrap gap-x-5">
        {columns.map(c => <a key={c[0].code} aria-current={group === c ? "page" : undefined}
          className={link + " aria-[current=page]:font-bold"}
          href={href({ other: group === c ? other : c.find(t => t.code !== team)!.code }, "grid")}>
          {c[0].code} to {c.at(-1)!.code}
        </a>)}
      </nav>
      <a className={link} download href={"/data/matrix/results.csv?" + query()}>Download all matchups CSV</a>
      <div role="region" aria-label="Scroll across matchup columns" tabIndex={0} className="overflow-x-auto">
        <table className="w-full text-center">
          <caption className="pb-3">{show} · {sample} · Minimum {filters.min} · Through {cutoff}</caption>
          <thead><tr>
            <th scope="col" className="sticky left-0 bg-background">Rank · Team</th>
            <th scope="col">Net</th>
            {group.map(t => <th scope="col" key={t.code} title={t.name}>{t.code}</th>)}
          </tr></thead>
          <tbody>{rows.map(r => <tr key={r.code} className={"border-t " + (r.code === team ? "bg-muted" : "")}>
            <th scope="row" className="sticky left-0 min-w-24 bg-background" title={r.name}>{r.rank ?? "–"} · {r.code}</th>
            <td className="min-w-12">{r.rank ? signed.format(r.net) : "–"}</td>
            {group.map(t => {
              const c = r.cells.get(t.code)!;
              return <td key={t.code} className="min-w-20">
                {r.code === t.code ? "×" :
                  <a className={link + " min-w-16 justify-center aria-current:ring-2"}
                    aria-current={r.code === team && t.code === other ? "true" : undefined}
                    href={href({ team: r.code, other: t.code })}>
                    <span className="sr-only">{r.code} vs {t.code} · {c.result ?? (c.count ? "Below minimum" : "No games")} · </span>
                    {value(c, show)}
                  </a>}
              </td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
    </section>
    <div className="flex flex-wrap items-center gap-x-4">
      ESPN via SportsDataverse <a className={link} href={source.url}>Season source CSV</a>
      <a className={link} href={license}>CC BY 4.0</a>
    </div>
  </section>;
}

export default async function MatrixPage({ searchParams }: { searchParams: Promise<MatrixSearch> }) {
  const report = teamMatrix(await searchParams);
  const { filters, first, end } = report ?? teamMatrix({})!;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA matchup matrix">
      See which teams led their opponents in head-to-head wins. Includes playoff games between NBA clubs.
    </PageHeader>
    <form action="/data/matrix#results" className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(["team", "other"] as const).map(k => <label key={k} className="grid min-w-0 gap-1">{k === "team" ? "Team" : "Opponent"}
          <select name={k} className={field} defaultValue={filters[k]}>
            {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>)}
        {(Object.keys(matrixFilters) as (keyof typeof matrixFilters)[]).map(k =>
          <label key={k} className="grid min-w-0 gap-1">{labels[k]}
            <select name={k} className={field} defaultValue={filters[k]}>
              {matrixFilters[k].map(v => <option key={v}>{v}</option>)}
            </select>
          </label>)}
        <label className="grid min-w-0 gap-1">Through date
          <input type="date" name="through" defaultValue={filters.through} className={field}/>
        </label>
      </div>
      <p>Choose {first} to {end} for this season. Leave blank to use the last date when changing seasons.</p>
      <div className="flex flex-wrap gap-x-4">
        <button className={buttonVariants({ className: "min-h-11" })}>Compare matchups</button>
        <a className={link} href="/data/matrix">Reset</a>
      </div>
    </form>
    {report ? <Results report={report}/> :
      <p id="results" role="alert">Choose different teams, listed filters and a date in the season. Default settings are shown.</p>}
  </div>;
}
