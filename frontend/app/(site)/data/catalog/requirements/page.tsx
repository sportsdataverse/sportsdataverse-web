import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { buttonVariants } from "@components/ui/buttonVariants";
import { requirements, requirementsPath, leagues, type Params } from "@lib/catalogRequirements";
import { fields, seasons } from "@lib/catalogView";
import { license } from "@lib/publicData";

export const metadata = { title: "Required field planner" };
const action = textLink + " inline-flex min-h-11 items-center";
const input = control + " min-h-11 max-sm:text-base";
const number = (n: number) => n.toLocaleString("en-US");
const base = requirementsPath;

export default async function RequirementsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const result = requirements(await searchParams);
  if (!result) return <div className="mx-auto max-w-4xl px-4 pb-12">
    <PageHeader title="Required field planner">Choose at least one distinct catalog field and a target of 1 to 999,999 rows. Check your league, season and counting mode.</PageHeader>
    <a className={action} href={base}>Reset requirements</a>
  </div>;
  const { requested, mode, minimum, league, season, rows, plan, path } = result;
  const download = path.replace("?", "/audit.csv?");
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-20 [overflow-wrap:anywhere]">
    <PageHeader compact title="Required field planner">Find public files with enough rows that contain all the fields you need.</PageHeader>
    <nav aria-label="Starting points" className="flex flex-wrap gap-x-5">
      <a href="/data/catalog" className={action}>Back to catalog</a>
      <a href={base} className={action}>Roster preset</a>
      <a href={base + "?req=away_score&req=home_score"} className={action}>Game scores preset</a>
      <a href={base + "?req=team_abbreviation&req=stat_name&req=value"} className={action}>Team metrics preset</a>
    </nav>
    <form key={path} id="settings" action={base + "#results"} className={panel + " scroll-mt-24"}>
      <fieldset className="min-w-0">
        <legend className="font-bold">Required fields · select at least one</legend>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3">
          {fields.map(field => <label key={field} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" name="req" value={field} className="size-5 shrink-0" defaultChecked={requested.includes(field)} />
            {field}
          </label>)}
        </div>
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid min-w-0 gap-1">League
          <select className={input} name="league" defaultValue={league}>
            <option value="all">All leagues</option>{leagues.map(l => <option key={l}>{l}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Season ending
          <select className={input} name="season" defaultValue={season}>
            <option value="all">All seasons</option>{seasons.map(y => <option key={y}>{y}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Count
          <select className={input} name="mode" defaultValue={mode}>
            <option value="usable">Usable values</option><option value="recorded">Recorded values</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Rows per file
          <input className={input} name="minimum" required inputMode="numeric" pattern="[1-9][0-9]{0,5}" title="1 to 999,999 without commas" defaultValue={minimum} />
        </label>
      </div>
      <p className="text-sm">Recorded values are nonblank. Usable counts also exclude invalid numbers and nonfinal scores, keeping valid zeroes.</p>
      <button type="submit" className={buttonVariants() + " min-h-11"}>Check files</button>
    </form>
    <section className="scroll-mt-24 space-y-3" tabIndex={-1} id="results">
      <h2 className="text-2xl font-bold">{rows.length ? (plan?.selected.length ?? 0) + " of " + rows.length + " files meet the target" : "No files for this league and season"}</h2>
      <p>{number(Number(minimum))} rows with {mode} values for {requested.join(", ")}.</p>
      <div className="flex flex-wrap gap-x-5">
        {plan && <a href={plan.path} className={action}>Plan matching downloads</a>}
        <a href="#settings" className={action}>Edit requirements</a>
        <a href={path} className={action}>Link to these results</a>
        {!!rows.length && <>
          <a href={download} download className={action}>Download file audit CSV</a>
          <a href={download + "&detail=fields"} download className={action}>Download field counts CSV</a>
        </>}
      </div>
      {!!rows.length && <p>We count rows per file, including repeats. The lower bound assumes gaps affect different rows. The upper bound is the smallest field count. Only the lower bound qualifies a file. If the target falls between the bounds, check the original rows for overlap.</p>}
      <div className="grid items-start gap-4 md:grid-cols-2">
        {rows.map(({file, grain, links, status, missing, range, details}) => <article key={file.sha256} className={panel}>
          <h3 className="text-lg font-bold">{file.name} · {file.year}</h3>
          <p>{grain} · {number(file.rows)} rows</p>
          <p className="font-bold">{status}{range && <> · {number(range.lower)}{range.upper !== range.lower && "–" + number(range.upper)} rows</>}</p>
          {!!missing.length && <p>Missing {missing.join(", ")}</p>}
          {!!range?.shortfall && <p>At least {number(range.shortfall)} rows short.</p>}
          {status === "Unmeasured" && <p>Missing a verified field count. Inspect the source file.</p>}
          <details>
            <summary className="min-h-11 cursor-pointer py-2 font-medium">Review field counts</summary>
            <ul>{details.map(d => <li key={d.field} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-t text-sm">
              {d.audit ? <a className={action} href={d.audit}>{d.field}</a> : d.field}
              <span>{!d.supported ? "Absent" : d.count === null ? "Unknown" : number(d.count) + " " + mode}</span>
            </li>)}</ul>
          </details>
          <div className="flex flex-wrap gap-x-5">
            <a className={action} href={links.catalog}>Open release</a>
            <a className={action} href={links.path}>Quality checks</a>
            <a className={action} href={file.url}>Original CSV</a>
          </div>
        </article>)}
      </div>
    </section>
    <p>ESPN via SportsDataverse · <a href={license} className={action}>CC BY 4.0</a></p>
  </div>;
}
