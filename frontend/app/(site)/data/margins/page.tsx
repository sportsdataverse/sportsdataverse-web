import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { gameMargins, marginOrders, marginSides, type MarginSearch } from "@lib/gameMargins";
import { license } from "@lib/publicData";
import { sqlTeams } from "@lib/sqlTeams";
import { years } from "@lib/standings";

export const metadata = { title: "NBA scoring margins" };
const input = control + " min-h-11 min-w-0 max-sm:text-base";
const link = textLink + " inline-flex min-h-11 items-center";
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 1 });
const percent = (n: number | null) => n === null ? "No games" : (n * 100).toFixed(1) + "%";
type Report = NonNullable<ReturnType<typeof gameMargins>>;
const record = (r: Report["outside"]) => [r.wins, r.losses, r.ties].join("–");
const url = "/data/margins?";

function Evidence({ report }: { report: Report }) {
  const { selected, evidence, filters, query, focus } = report;
  return <section id="games" tabIndex={-1} className={panel + " scroll-mt-24"}>
    <h3 className="text-lg font-bold">{selected.name} finishes · {selected.label} points · {selected.count} {selected.count === 1 ? "game" : "games"}</h3>
    {evidence.length ? <>
      <p>{filters.order} first · {focus.code} score first. Select any date to check the archived game.</p>
      <div className="flex flex-wrap gap-x-4">
        <a className={link} download href={"/data/margins/results.csv?" + query({ detail: "games" })}>Download selected games CSV</a>
        <a className={link} href="#bands">Back to margin bands</a>
      </div>
      <ol className="divide-y">{evidence.map(g => <li key={g.ref} className="flex flex-wrap items-center gap-x-4 py-1">
        <a className={link} href={"/data/lookup?record=" + g.ref + "#record"}>{g.date}</a>
        <span>{g.side} vs. {g.opponent} · {g.scored}–{g.allowed} · Margin {signed.format(g.scored - g.allowed)}</span>
      </li>)}</ol>
    </> : <p>No games in this band. <a className={link} href="#bands">Choose another band</a></p>}
  </section>;
}

function Distribution({ report }: { report: Report }) {
  const { bands, selected, query, sensitivity, outside, filters, teamCount, leagueCount, teamSpread, leagueSpread } = report;
  const close = bands[0];
  return <>
    <div className={panel}>
      <h3 className="text-lg font-bold">{close.count} of {teamCount} games within {filters.close} {filters.close === "1" ? "point" : "points"}</h3>
      <p>Win percentage · Close {percent(close.rate)} · Other games {percent(outside.rate)}
        {close.rate !== null && outside.rate !== null && <> · Difference {signed.format((close.rate - outside.rate) * 100)} percentage points</>}</p>
      <p>Typical absolute margin · Team median {teamSpread.median} points · League median {leagueSpread.median} points<br/>
        90th percentile · Team {teamSpread.p90} points · League {leagueSpread.p90} points</p>
      <p>The median averages the middle two values for even samples. The 90th percentile is the first margin covering at least 90% of games.</p>
    </div>
    <section id="bands" tabIndex={-1} className="scroll-mt-24 space-y-3">
      <h3 className="text-lg font-bold">Share of games by final margin</h3>
      <p>Records show wins, losses and ties. League shares count each game once across {leagueCount} games, including this team.
        Gaps compare the team share with the league share in percentage points.</p>
      <SquareSeries label="band" metric="Share gap (pp)" rows={bands.map(b => ({ band: b.label, "Share gap (pp)": Number(b.gap!.toFixed(2)) }))}/>
      <div className="grid gap-3 md:grid-cols-3">
        {bands.map(b => <div key={b.name} className={panel + (selected === b ? " border-primary" : "")}>
          <h4 className="font-bold">{b.name} · {b.label} points</h4>
          <p>{b.count} games · {record(b)}<br/>Team {percent(b.share)} · League {percent(b.benchmark)}<br/>
            Gap {signed.format(b.gap!)} pp<br/>Mean signed margin {b.margin === null ? "—" : signed.format(b.margin)}</p>
          <a className={link} aria-current={b === selected ? "true" : undefined}
            href={url + query({ band: b.name }) + "#games"}>Inspect {b.name.toLowerCase()} finishes</a>
        </div>)}
      </div>
    </section>
    <details className={panel}>
      <summary className="cursor-pointer py-3 font-semibold">Try different close-game thresholds</summary>
      <p>Each row includes all smaller margins. Choose a threshold to apply it. The wide cutoff rises if needed to leave a middle band.</p>
      <ul className="divide-y">{sensitivity.map(b => <li key={b.max} className="flex flex-wrap items-center gap-x-4">
        <a className={link} href={url + query({ close: String(b.max), wide: String(Math.max(Number(filters.wide), b.max + 2)), band: "Close" }) + "#results"}>
          Within {b.max} {b.max === 1 ? "point" : "points"}
        </a>
        <span>{b.count} games · {record(b)} · Win rate {percent(b.rate)}</span>
      </li>)}</ul>
    </details>
    <Evidence report={report}/>
  </>;
}

export default async function MarginsPage({ searchParams }: { searchParams: Promise<MarginSearch> }) {
  const report = gameMargins(await searchParams);
  const { source, filters, query, first, end, focus, teamCount } = report ?? gameMargins({})!;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-16">
    <PageHeader compact title="NBA scoring margins">How often does a team play close games? Compare final scores across an archived season, including playoffs. A narrow final margin does not measure late-game possession pressure.</PageHeader>
    <form key={query().toString()} action="/data/margins#results" className={panel + " text-sm"}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid min-w-0 gap-1">Team
          <select name="team" className={input} defaultValue={focus.code}>
            {sqlTeams.map(t => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Season ending
          <select name="season" className={input} defaultValue={filters.season}>{years.map(y => <option key={y}>{y}</option>)}</select>
        </label>
        <label className="grid min-w-0 gap-1">Through date
          <input type="date" className={input} name="through" defaultValue={filters.through === end ? "" : filters.through}/>
        </label>
        <label className="grid min-w-0 gap-1">Designation
          <select name="side" className={input} defaultValue={filters.side}>{marginSides.map(s => <option key={s}>{s}</option>)}</select>
        </label>
        <label className="grid min-w-0 gap-1">Close through (points)
          <input type="number" required name="close" min="1" max="20" defaultValue={filters.close} className={input}/>
        </label>
        <label className="grid min-w-0 gap-1">Wide from (points)
          <input type="number" required name="wide" min="3" max="50" defaultValue={filters.wide} className={input}/>
        </label>
        <label className="grid min-w-0 gap-1">Game order
          <select name="order" className={input} defaultValue={filters.order}>{marginOrders.map(o => <option key={o}>{o}</option>)}</select>
        </label>
        <input type="hidden" name="band" value={filters.band}/>
      </div>
      <p>Choose a close limit from 1 to 20 and a wide cutoff at least two points higher, up to 50. Both limits count.
        Choose {first} to {end} for {source.year} or clear the date for a full season.</p>
      <div className="flex flex-wrap gap-x-4">
        <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Compare margins</button>
        <a className={link} href="/data/margins">Reset</a>
      </div>
    </form>
    {!report ? <p id="results" role="alert">Choose a valid season date and leave a middle band between whole-number limits. Default filters are shown.</p> :
      <section id="results" tabIndex={-1} className="scroll-mt-24 space-y-4 text-sm tabular-nums">
        <h2 className="text-xl font-bold">{focus.name} · {filters.side} · Through {filters.through}</h2>
        <p>Home and away follow schedule designations. Win rates count a tie as half a win. Small samples can give extreme results.</p>
        <div className="flex flex-wrap gap-x-4">
          <a className={link} href={url + query() + "#results"}>Link to report</a>
          {!!teamCount && <a className={link} download href={"/data/margins/results.csv?" + query()}>Download distribution CSV</a>}
          <a className={link} href={"/data/standings?" + new URLSearchParams({ season: filters.season, team: focus.code, sample: filters.side, through: filters.through }) + "#results"}>Standings for this sample</a>
        </div>
        {teamCount ? <Distribution report={report}/> : <p>No team games match. <a className={link} href={url + query({ through: end, side: "All" }) + "#results"}>Use the full season</a></p>}
        <div className="flex flex-wrap gap-x-4">
          <a className={link} href={source.url}>ESPN schedule via SportsDataverse</a>
          <a className={link} href={"/data/quality?dataset=nba-schedule&season=" + source.year}>Verify schedule</a>
          <a className={link} href={license}>CC BY 4.0</a>
        </div>
      </section>}
  </div>;
}
