import ReleaseLineage from "./ReleaseLineage";
import { checkAge, editionId, editions, historyFor, sourceReceipt } from "@lib/releaseHistory";
import { releases } from "@lib/publicQuality";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";

export default function ReleaseHistory({ id }: { id?: string | string[] }) {
  const selected = id === undefined ? editions.filter(e => e.slug === editions[0].slug && e.year === editions[0].year).at(-1) : editions.find(e => editionId(e) === id);
  const history = selected && historyFor(editions, selected);
  const gaps = releases.filter(r => !editions.some(e => e.slug === r.slug && e.year === r.year &&
    e.sha256 === r.sha256 && e.published));
  return <section id="source-history" className={panel + " scroll-mt-24 text-sm"}>
    <h2 className="text-xl font-bold">Source history</h2>
    <form id="edition-form" action="/data/releases#source-history" className="flex flex-wrap items-end gap-2">
      <label className="grid min-w-0 gap-2">File and checksum check (UTC)
        <select className={control + " min-h-11 w-full min-w-0"} name="edition" defaultValue={selected && editionId(selected)}>
          {editions.map(e => <option value={editionId(e)} key={editionId(e)}>
            {e.slug} · {e.year} · {e.checked.slice(0, 19).replace("T", " ")}
          </option>)}
        </select>
      </label>
      <button className={buttonVariants({ className: "min-h-11" })}>Show edition</button>
    </form>
    {selected && history ? <>
      <p>Published on GitHub · {selected.published ?? "Unknown"}<br />
        Added to the site catalog · {selected.ingested ?? "Unknown"}<br />
        Checksum checked · {selected.checked} · {checkAge(selected)}</p>
      <p>Compare the digest with your file. The upstream download at a fixed URL may change.</p>
      <ol className="space-y-2">
        {history.observations.map(({ entry, label }) => <li key={editionId(entry)}>
          {entry.checked} · {label}{entry === selected && " · Selected"}
          <code className="block break-all">{entry.sha256}</code>
        </li>)}
      </ol>
      {history.withdrawn ? <p>Edition withdrawn. Downloads are unavailable.</p> :
        <div className="flex flex-wrap items-center gap-4">
          {history.source ? <a className={textLink} href={history.source.url}>Last verified source</a>
            : <p>Verified file unavailable. Check the source archive before use.</p>}
          <a className={textLink} href={"/data/releases?edition=" + editionId(selected) + "#source-history"}>Share edition</a>
          <a className={textLink} download={"source-" + editionId(selected) + ".json"}
            href={"data:application/json;charset=utf-8," + encodeURIComponent(sourceReceipt(selected))}>Save source receipt</a>
        </div>}
      <ReleaseLineage selected={selected}/>
    </> : <p>That edition is unavailable. Select a recorded file above.</p>}
    <p>Files missing publication times · {gaps.length ? gaps.map(r => r.slug + " " + r.year).join(", ") : "None"}</p>
  </section>;
}
