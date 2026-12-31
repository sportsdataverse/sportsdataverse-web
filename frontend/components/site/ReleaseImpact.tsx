import type { Trace } from "@lib/releaseLineage";
import { releaseImpact } from "@lib/releaseImpact";
import { textLink } from "./PublicDataPage";

const link = textLink + " inline-flex min-h-11 items-center";

export default function ReleaseImpact({ trace }: { trace: Trace }) {
  const report = releaseImpact(trace);
  return <div className="space-y-2">
    <h4 className="font-bold">Connected views · {report.verified} verified · {report.unverified} unverified</h4>
    <p>{report.scope}</p>
    <ul className="divide-y">{report.views.map(view =>
      <li className="flex flex-wrap items-center justify-between gap-x-3" key={view.label}>
        {view.url ? <a className={link} href={view.url}>{view.label}</a>
          : <span className="py-3">{view.label} · Unverified</span>}
        <span className="text-muted-foreground">via {view.via.join(" and ")}</span>
      </li>)}</ul>
    <div className="flex flex-wrap gap-x-5">
      <a href={report.verification} className={link}>Verify selected season</a>
      <a href={report.provenance} className={link}>Share lineage</a>
      <a className={link} download={"lineage-" + report.edition + ".json"}
        href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(report, null, 2))}>
        Download lineage proof (JSON)
      </a>
    </div>
  </div>;
}
