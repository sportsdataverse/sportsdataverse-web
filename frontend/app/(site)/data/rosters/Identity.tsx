import { textLink } from "@components/site/PublicDataPage";
import type { RosterReport } from "@lib/rosterComparison";
import type { continuity } from "@lib/rosterListings";
import { identityAudit } from "@lib/rosterIdentity";

export default function Identity({ report, sides }: {
  report: RosterReport; sides: NonNullable<ReturnType<typeof continuity>>["sides"];
}) {
  const result = identityAudit(sides);
  if (!result) return <p>These sources cannot confirm a shared identifier.</p>;
  const { confirmed, eligible, edition, audit } = result;
  return <div className="space-y-2 border-t pt-3" id="identity">
    <h3 className="font-semibold">Shared ESPN roster identifiers</h3>
    <p>{confirmed} confirmed pairs · {report.shared} shared exact spellings</p>
    <p>Eligible listings · A {eligible[0]} of {audit[0].length} · B {eligible[1]} of {audit[1].length}</p>
    <p>Both records must carry the same ESPN identifier in these releases. Conflicting names and duplicate team records
      remain unlinked. A match confirms a shared source key only. It cannot establish a transfer.</p>
    <details>
      <summary className="cursor-pointer py-3 font-semibold">Review match decisions</summary>
      <ul className="divide-y">{audit.flatMap((rows, i) => rows.map(({ row, multi, reason }, j) =>
        <li className="py-2" key={i + "-" + j}>{i ? "B" : "A"} · {row.name} · {reason}
          {multi && " · Also listed on another team this season"}</li>))}</ul>
    </details>
    <p className="text-muted-foreground">Mapping edition · {edition}</p>
    <a download className={textLink + " inline-flex min-h-11 items-center"}
      href={"/data/rosters/audit.csv?" + new URLSearchParams(report.selection)}>Download match audit (CSV)</a>
  </div>;
}
