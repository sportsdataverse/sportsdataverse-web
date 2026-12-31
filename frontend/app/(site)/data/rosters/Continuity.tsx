import { panel, textLink } from "@components/site/PublicDataPage";
import type { RosterReport } from "@lib/rosterComparison";
import { continuity } from "@lib/rosterListings";
import Identity from "./Identity";

export default function Continuity({ report }: { report: RosterReport }) {
  const data = continuity(report);
  if (!data) return <p>Listing details are unavailable for this release. Compare exact names above.</p>;
  const { sides, groups, normalized, variants } = data;
  const years = [report.a.year, report.b.year].sort();
  const releases = sides.slice(0, years[0] === years[1] ? 1 : 2);
  const example = releases.find(s => s.collision)?.collision;
  return <section id="continuity" className={panel + " scroll-mt-24 text-sm [overflow-wrap:anywhere]"} tabIndex={-1}>
    <h2 className="text-xl font-bold">Roster continuity</h2>
    <p>Full selections · {report.shared} shared exact spellings · {normalized} shared after removing accents and trimming
      and collapsing spaces. The preview keeps original listings separate.</p>
    {variants.map(v => <p key={[...v][0]} className="whitespace-pre-wrap">Possible variants · {[...v].join(" / ")}</p>)}
    <div className="grid gap-3 sm:grid-cols-2">
      {sides.map(({ side, selected }, i) => <details key={side.path} className="min-w-0">
        <summary className="cursor-pointer py-3 font-semibold">{i ? "B" : "A"} · {side.team} · {side.year} · {selected.length} listings</summary>
        <ul className="divide-y">{selected.map(({ ref, name, position }, index) =>
          <li key={ref + index} className="py-2">{name} · {position || "Position unknown"} · {side.season.source.file}</li>)}</ul>
      </details>)}
    </div>
    <h3 className="font-semibold">Exact spellings by listed position</h3>
    <ul>{groups.map(g => <li key={g.position}>{g.position} · {g.shared} shared · {g.a} in A · {g.b} in B</li>)}</ul>
    <p>Missing positions are excluded. A spelling can appear in multiple groups.</p>
    <details>
      <summary className="cursor-pointer py-3 font-semibold">Season coverage · {years[0]} to {years[1]}</summary>
      <p>Season ending years are the earliest and latest observations. These files omit individual listing dates.</p>
      {releases.map(({ side, clubs, absent, excluded, repeats, multiTeam, missing }) =>
        <div className="my-2" key={side.year}>
          <a className={textLink + " inline-flex min-h-11 items-center"} href={side.season.source.url}>{side.season.source.file}</a>
          <p>{clubs.length} teams · {repeats} extra same-team name listings · {multiTeam} names across teams · {missing} missing positions</p>
          {absent.length > 0 && <p>Missing team labels compared with the other season · {absent.join(", ")}</p>}
          {(absent.length > 0 || excluded > 0) && <p>Partial coverage · {excluded} source rows omitted for missing team or usable player name.</p>}
        </div>)}
      {example && <p>One spelling on multiple teams · {example[0]} · {[...example[1]].join(", ")}</p>}
      <p>Team labels can change. An absent label alone cannot establish a franchise departure.</p>
    </details>
    <Identity report={report} sides={sides}/>
  </section>;
}
