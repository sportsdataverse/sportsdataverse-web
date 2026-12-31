import PageHeader from "@components/site/PageHeader";
import SquareSeries from "@components/site/SquareSeries";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import { buttonVariants } from "@components/ui/buttonVariants";
import { flipChoices, standingFlips } from "@lib/standingFlips";
import { license } from "@lib/publicData";

export const metadata = { title:"Close-game standings sensitivity" };
const action = textLink+" inline-flex min-h-11 items-center";
const labels = { swing:"Result to reverse", margin:"Maximum margin", limit:"Maximum reversals", venue:"Team venue" };

export default async function FlipsPage({ searchParams }:{
  searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const report = standingFlips(await searchParams);
  if (!report) return <div className="mx-auto max-w-3xl px-4 py-16">
    <h1 className="text-xl font-bold">Invalid standings scenario</h1>
    <p>Choose one value per setting and the all-games sample.</p>
    <a href="/data/standings/flips" className={action}>Restore the Boston example</a>
  </div>;
  const { base, eligible, steps, scope, settings, path, params } = report;
  const final = steps.at(-1);
  const download = "/data/standings/flips/scenarios.csv?"+params+"&export=";
  const first = steps.find(s=>s.best.rank<=+base.goal);
  const sure = steps.find(s=>s.worst.rank<=+base.goal);
  return <div className="mx-auto max-w-4xl space-y-5 px-4 pb-16">
    <PageHeader title="Close-game reversals">
      How much would the standings change if a few close games went the other way?
    </PageHeader>
    <section className={panel}>
      <h2 className="text-xl font-bold">{base.focus.name} · {base.source.year} through {base.through}</h2>
      <p>All completed NBA club games including playoffs. Minimum {base.min} games for a rank.
        Each reversal changes both clubs’ records. Ranks use win percentage, with half credit for ties.
        Equal rates share a rank. No playoff tiebreakers or predictions.</p>
      <a href={"/data/standings?"+base.query()+"#results"} className={action}>Change team, season, cutoff or target in standings</a>
      <form action="/data/standings/flips#results" className="grid gap-3 sm:grid-cols-2">
        {[...base.query()].map(([key,v])=><input type="hidden" key={key} name={key} value={v}/>)}
        {(Object.keys(labels) as (keyof typeof labels)[]).map(key=><label key={key} className="grid min-w-0 gap-1">{labels[key]}
          <select name={key} className={control+" min-h-11 min-w-0 max-sm:text-base"} defaultValue={settings[key]}>
            {flipChoices[key].map(v=><option key={v}>{v}</option>)}
          </select>
        </label>)}
        <button className={buttonVariants({className:"min-h-11"})}>Test reversals</button>
        <a href={path+"#results"} className={action}>Link to these results</a>
      </form>
    </section>
    <section id="results" tabIndex={-1} className={panel+" scroll-mt-24 tabular-nums"}>
      <h2 className="text-xl font-bold">{eligible.length} candidates · {scope} games in scope</h2>
      <p>Venue limits which games can change. The denominator stays at {base.focus.count} games.</p>
      {!final ? <p>Below the game minimum. Choose a later date or a lower minimum.</p> : <>
        <p className="text-lg font-semibold">After {final.i} reversals · Best #{final.best.rank} · Worst #{final.worst.rank}</p>
        <p>These are the exact extremes across every choice of that many candidates. Each step can use different games.
          The closest-first path sorts by margin, then date and game reference.</p>
        {!eligible.length && <p>No eligible games. Widen the margin or switch results to reverse.</p>}
        {base.line ? <p>Top {base.goal} · First possible at {first?.i ?? "no tested count"} ·
          First guaranteed at {sure?.i ?? "no tested count"} reversals.</p> :
          <p>Too few teams qualify for the selected target.</p>}
        {final.i>0 && <SquareSeries metric="Closest-first rank" label="step" rows={steps.map(s=>({
          step:s.i+" reversed", "Closest-first rank":s.rank,
        }))}/>}
        <ol className="divide-y">{steps.map(s=><li key={s.i} className="py-2">
          <strong>{s.i} reversed · Rank #{s.rank}</strong> · {(100*s.rate).toFixed(1)}% · Range #{s.best.rank} to #{s.worst.rank}
          {!!s.tied.length && <p>Tied with {s.tied.join(", ")}</p>}
        </li>)}</ol>
        <a className={action} download href={download+"ranks"}>Download reversal ranks CSV</a>
        {eligible.length>0 && <details>
          <summary className="cursor-pointer py-3 font-semibold">Which games produce these ranks?</summary>
          <p>Final step · Each label marks a game in one set producing that rank.</p>
          <ol>{eligible.map(g=><li key={g.ref} className="border-b py-1">
            <a className={action} href={"/data/lookup?record="+g.ref+"#record"}>
              {g.date} · {g.side} vs {g.opponent} · {g.scored}–{g.allowed}
            </a>
            <p>{[final.refs.includes(g.ref) && "Closest",final.best.refs.includes(g.ref) && "Best",
              final.worst.refs.includes(g.ref) && "Worst"].filter(Boolean).join(" · ") || "Other candidate"}</p>
          </li>)}</ol>
          <a className={action} download href={download+"games"}>Download candidate games CSV</a>
        </details>}
      </>}
    </section>
    <footer className="flex flex-wrap gap-x-4"><a className={action} href={base.source.url}>ESPN schedule via SportsDataverse</a>
      <a className={action} href={license}>CC BY 4.0</a></footer>
  </div>;
}
