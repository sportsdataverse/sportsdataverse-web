import { triage } from "@lib/changeTriage";
import { checked, releases } from "@lib/publicQuality";
import { releaseLinks } from "@lib/qualityView";
import { panel, textLink } from "./PublicDataPage";
import ChangeNote from "./ChangeNote";

export default function ChangeReview({ slug, year }: { slug: string; year: string }) {
  const review = triage(slug, Number(year));
  if (!review) return null;
  const { after, before, changes, delta, age, cadence, timing, flags } = review;
  const revision = [after.release.sha256, before?.release.sha256].join("/");
  return <section className={panel + " scroll-mt-24 text-sm"} id="changes">
    <h2 className="text-xl font-semibold">Review changes · {after.release.name} · {year}</h2>
    <div className="flex flex-wrap gap-x-4">
      {releases.map(r => <a className={textLink + " inline-flex min-h-11 items-center"}
        key={r.slug + r.year} aria-current={r.sha256 === after.release.sha256 ? "page" : undefined}
        href={releaseLinks(r).path + "&triage=1#changes"}>{r.name} · {r.year}</a>)}
    </div>
    <p>Producer schedule · {cadence}. Age on {checked.slice(0, 10)} · {age ?? "Unknown"} days.
      {" "}{timing}. Flags · {flags}.</p>
    {!before && <p>No earlier season available.</p>}
    {(before?.partial || after.partial) && <p>One season may be partly observed. Treat changes as provisional.</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      {[before, after].map(view => view && <div key={view.release.year} className="min-w-0 space-y-2">
        <h3 className="font-semibold">{view.release.year} · {view.release.rows.toLocaleString("en-US")} records</h3>
        <p>{view.phase} · Published {view.release.updated.slice(0, 10)}</p>
        {view.names && <p>{view.names.listed} lookup entries · {view.names.distinct} distinct spellings ·
          {" "}{view.names.multi} names on multiple teams · {view.names.extra} repeated entries.
          {view.names.listed !== view.release.rows && " Lookup and file counts differ. Name coverage is incomplete."}</p>}
        <p>Measured projected fields · {view.projected?.length ?? "Unknown"}</p>
        <ul className="divide-y [overflow-wrap:anywhere]">{view.coverage.map(({ field, cell }) =>
          <li className="py-2" key={field}>{field} · {cell.percent ?? "Unknown"} · {cell.detail}</li>)}</ul>
      </div>)}
    </div>
    {changes && <p>Added fields · {changes.added.join(", ") || "None"}. Removed fields · {changes.removed.join(", ") || "None"}.</p>}
    {before && <p>Change in file rows · {after.release.rows - before.release.rows}.
      {delta && <> Change in distinct spellings · {delta.distinct}. Change in repeated entries · {delta.extra}.</>}</p>}
    {after.names && <p>Names cannot establish player identity. Repeated entries count each row beyond the first exact spelling.</p>}
    <ChangeNote key={revision} file={slug + "/" + year} revision={revision}/>
  </section>;
}
