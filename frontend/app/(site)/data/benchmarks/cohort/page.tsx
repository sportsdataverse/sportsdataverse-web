import PageHeader from "@components/site/PageHeader";
import PeerMovement from "@components/site/PeerMovement";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { buttonVariants } from "@components/ui/buttonVariants";
import { fixedCohort, periods, cohortPath } from "@lib/fixedCohort";
import { sqlTeams } from "@lib/sqlTeams";
import { metrics, samples, type Choices } from "@lib/teamBenchmarks";
import { license } from "@lib/publicData";

export const metadata = { title: "NBA common cohort" };
const action = textLink + " inline-flex min-h-11 items-center";
const select = control + " min-h-11 min-w-0 max-sm:text-base";

export default async function CohortPage({ searchParams }: { searchParams: Promise<Choices> }) {
  const report = fixedCohort(await searchParams);
  if (!report) return <div className="mx-auto max-w-4xl space-y-5 px-4">
    <PageHeader title="NBA common cohort">Choose one listed measure and a reference season inside the period.</PageHeader>
    <a href={cohortPath} className={action}>Reset comparison</a>
  </div>;
  const { series, key, label, period, reference, min, focus, mean, spread, excluded, digits, ascending, link } = report;
  const count = series[0].rows.length;
  const team = focus.code;
  const chosen = excluded.find(t => t.code === team);
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20">
    <PageHeader compact title="NBA common cohort">Track a team against the same teams each season and compare with the full eligible league.</PageHeader>
    <form key={link()} action={cohortPath + "#trajectory"} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <label className="grid min-w-0 gap-1">Seasons ending
        <select className={select} name="period" defaultValue={period}>
          {Object.keys(periods).map(p => <option key={p}>{p}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Reference within period
        <select className={select} name="reference" defaultValue={reference}>
          {periods["2024–2026"].map(year => <option key={year}>{year}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Measure
        <select className={select} name="metric" defaultValue={key}>
          {metrics.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Minimum games each year
        <select className={select} name="min" defaultValue={min}>{samples.map(n => <option key={n}>{n}</option>)}</select>
      </label>
      <label className="grid min-w-0 gap-1">Focus team
        <select className={select} name="team" defaultValue={team}>
          {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
        </select>
      </label>
      <button className={buttonVariants({ className: "min-h-11" })}>Compare ranks</button>
    </form>
    <section id="trajectory" tabIndex={-1} className={panel + " scroll-mt-24 tabular-nums"}>
      <h2 className="text-xl font-bold">{focus.name} · {label}</h2>
      <p>{count} of {sqlTeams.length} teams reached {min} {min === "1" ? "game" : "games"} in every season of {period}.
        {period.endsWith("2026") && " Samples in 2026 range from 4 to 82 games."}</p>
      {key === "totalRebounds" && <p>Unequal schedules can distort totals.{" "}
        <a href={link({ metric: "avgRebounds" }) + "#trajectory"} className={action}>Use rebounds per game</a></p>}
      <p>{reference} cohort mean {mean.toFixed(3)} · Population standard deviation {spread.toFixed(3)}.
        {" "}The z-score measures distance above or below this fixed mean in standard deviations.
        {!spread && " No scores because the reference values are identical."}</p>
      {chosen && <p className="border-l-2 border-primary pl-3">{team} missed the cutoff in {chosen.short.map(s => s.year).join(", ")}.
        {" "}<a href={link({ min: "1" }) + "#trajectory"} className={action}>Include shorter seasons</a></p>}
      <ol className="grid gap-3 md:grid-cols-3">{series.map(s => {
        const row = s.rows.find(t => t.code === team);
        const lg = s.league.find(t => t.code === team);
        return <li className="min-w-0 border-t pt-2" key={s.year}>
          <h3 className="font-semibold">{s.year}{lg && " · " + lg.value.toFixed(digits) + " in " + lg.games + " games"}</h3>
          <p>League rank {lg?.rank ?? "—"} / {s.league.length}</p>
          <p>Cohort rank {row?.rank ?? "—"} / {count}</p>
          <p>Cohort median {s.median.toFixed(digits)} · z-score {row?.score?.toFixed(3) ?? "—"}</p>
          <a href={s.source.url} className={action}>Source for {s.year}</a>
        </li>;
      })}</ol>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Outside the common cohort ({excluded.length})</summary>
        {!excluded.length && <p>All teams reached the minimum every year.</p>}
        <ul>{excluded.map(t => <li key={t.code}>
          <a className={action} href={link({ team: t.code }) + "#trajectory"}>{t.name}</a>
          {" · "}{t.short.map(s => s.year + " · " + (s.games === undefined ? "No listing" : s.games + " games")).join(", ")}
        </li>)}</ul>
      </details>
      <a className={action} download href={link().replace("?", "/scores.csv?")}>Download {series.length * count} cohort scores (CSV)</a>
    </section>
    <PeerMovement series={series} code={team} ascending={ascending} percentages={key.endsWith("Pct")}/>
    <p className="text-sm">Adapted from ESPN via SportsDataverse · <a className={action} href={license}>CC BY 4.0</a>
      {" · "}<a href={"/data/benchmarks?" + new URLSearchParams({ team, metric: key, season: reference, min })} className={action}>Reference season rankings</a></p>
  </div>;
}
