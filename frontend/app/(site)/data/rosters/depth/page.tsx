import PageHeader from "@components/site/PageHeader";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import DepthEvidence from "@components/site/DepthEvidence";
import { buttonVariants } from "@components/ui/buttonVariants";
import { license } from "@lib/publicData";
import { templates } from "@lib/roleCapacity";
import { rosterDepth, unitChoices } from "@lib/rosterDepth";

export const metadata = { title:"Basketball roster depth by listed position" };
const link = textLink+" inline-flex min-h-11 items-center";
const field = control+" min-h-11 min-w-0 max-sm:text-base";

export default async function DepthPage({ searchParams }:{
  searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const data = rosterDepth(await searchParams);
  if (!data) return <div className="mx-auto max-w-3xl px-4 py-16">
    <h1 className="text-xl font-bold">Roster depth unavailable</h1>
    <p>Choose two distinct archived rosters and one value per setting. Both sources must match the position index.</p>
    <a className={link} href="/data/rosters/depth">Restore the NBA example</a>
  </div>;
  const { sides, selection, units, pattern, query, path } = data;
  const download = "/data/rosters/depth/roles.csv?" + query + "&export=";
  const difference = sides[1].selected.known.capacity-sides[0].selected.known.capacity;
  return <div className="mx-auto max-w-5xl space-y-5 px-4 pb-14">
    <PageHeader title="Roster depth">
      How many separate groups of five can each roster fill from listed positions?
      Season files can span multiple dates. They cannot establish who was available together or how a coach used them.
    </PageHeader>
    <form action="/data/rosters/depth#results" className={panel}>
      <h2 className="text-xl font-bold">{selection.league} · {selection.a} {selection.yearA} and {selection.b} {selection.yearB}</h2>
      {Object.entries(selection).map(([key,value])=><input type="hidden" name={key} value={value} key={key}/>)}
      <div className="grid items-end gap-3 sm:grid-cols-3">
        <label className="grid min-w-0 gap-1">Guards, forwards, centers
          <select className={field} name="pattern" defaultValue={pattern}>{Object.keys(templates).map(t=><option key={t}>{t}</option>)}</select>
        </label>
        <label className="grid min-w-0 gap-1">Groups to fill
          <select className={field} name="units" defaultValue={units}>{unitChoices.map(t=><option key={t}>{t}</option>)}</select>
        </label>
        <button className={buttonVariants({className:"min-h-11"})}>Compare depth</button>
      </div>
      <div className="flex flex-wrap gap-x-4">
        <a className={link} href={"/data/rosters?"+new URLSearchParams(selection)+"#teams"}>Choose other rosters</a>
        <a className={link} href={path+"#results"}>Share these settings</a>
        <a className={link} href={"/data/rosters/depth?league="+(selection.league==="NBA"?"MBB":"NBA")}>
          {selection.league==="NBA"?"College":"NBA"} example</a>
      </div>
    </form>
    <section className="scroll-mt-24 space-y-4" id="results" tabIndex={-1}>
      <h2 className="text-xl font-bold">Listed positions · {difference ? Math.abs(difference)+" more complete group"+(Math.abs(difference)===1?"":"s")+" in "+(difference>0?"B":"A") : "Equal capacity"}</h2>
      <p>G includes PG and SG. F includes SF and PF. G-F can fill either role once. C covers center.
        Unknown, blank and ATH labels count only in the flexible scenario, where each can fill any one slot.
        Missing identifiers and repeated identifiers within a team are excluded in both scenarios.</p>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">{sides.map((s,i)=>
        <DepthEvidence key={i} entry={s} side={i?"B":"A"}/>)}</div>
      <div className="flex flex-wrap gap-x-5">
        <a className={link} download href={download+"checks"}>Download role constraints CSV</a>
        <a className={link} download href={download+"peers"}>Download peer rosters CSV</a>
        <a className={link} href={license}>CC BY 4.0</a>
      </div>
    </section>
  </div>;
}
