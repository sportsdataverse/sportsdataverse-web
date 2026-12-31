import { traceRelease } from "@lib/releaseLineage";
import type { Edition } from "@lib/releaseHistory";
import ReleaseImpact from "./ReleaseImpact";

export default function ReleaseLineage({ selected }: { selected: Edition }) {
  const trace = traceRelease(selected);
  if (!trace) return null;
  return <section id="lineage" className="scroll-mt-24 space-y-3 border-t pt-4 [overflow-wrap:anywhere]">
    <h3 className="text-lg font-bold">Where this file is used</h3>
    <p>{trace.slug} · {trace.year} · {trace.sourceRows === null ? "Source unverified" : trace.sourceRows + " source rows"}</p>
    <p>These snapshots were rebuilt from pinned public files. Counts describe each output separately.
      Matching checksums verify the rebuild against the site snapshot, without rechecking GitHub today.</p>
    <ul className="space-y-2">{trace.artifacts.map(item =>
      <li key={item.name} className="rounded-md bg-muted p-3">
        <strong>{item.name}.json · {item.reason ? "Unverified" : item.count + " " + item.unit}</strong>
        <p>{item.reason ?? item.method}</p>
        <details>
          <summary className="cursor-pointer py-3">Rebuild details · {item.name}</summary>
          <p>Builder · scripts/{item.builder}</p>
          <p>Recorded snapshot SHA-256 after JSON serialization</p>
          <code className="break-all">{item.snapshotSha256}</code>
        </details>
      </li>)}</ul>
    <ReleaseImpact trace={trace}/>
  </section>;
}
