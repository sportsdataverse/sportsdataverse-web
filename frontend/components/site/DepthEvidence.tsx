import SquareSeries from "./SquareSeries";
import { panel, textLink } from "./PublicDataPage";
import type { rosterDepth } from "@lib/rosterDepth";

type Entry = NonNullable<ReturnType<typeof rosterDepth>>["sides"][number];
const link = textLink+" inline-flex min-h-11 items-center";

export default function DepthEvidence({ entry, side }:{ entry:Entry; side:string }) {
  const { selected:t, peers, rank, equal, covered } = entry;
  const depends = peers.filter(p=>!p.known.covered && p.flexible.covered).length;
  const { known, flexible } = t;
  return <section className={panel+" min-w-0 text-sm tabular-nums"}>
    <h3 className="text-lg font-bold">{side} · {t.team} {entry.side.year}</h3>
    <p className="text-lg font-semibold">{known.capacity} complete group{known.capacity===1?"":"s"} · {t.verdict}</p>
    <p>{t.listings} listings · {t.excluded} excluded · {t.missing} unknown roles</p>
    <SquareSeries metric="Listings" label="Role" rows={[
      { Role:"Guard", Listings:t.guards },{ Role:"Forward", Listings:t.forwards },
      { Role:"Center", Listings:t.centers },{ Role:"G-F", Listings:t.hybrids },
    ]}/>
    <p>G {t.guards} · F {t.forwards} · C {t.centers} · G-F {t.hybrids}</p>
    <p>Tightest roles · {known.tightest}</p>
    <p>{known.covered ? "Fewest targeted removals to break coverage · "+known.removals :
      "Minimum extra listings needed with suitable roles · "+known.shortage}</p>
    <p>With flexible unknowns · {flexible.capacity} complete group{flexible.capacity===1?"":"s"} · {flexible.shortage} extra listing{flexible.shortage===1?"":"s"} needed</p>
    <details>
      <summary className="cursor-pointer py-3 font-semibold">Inspect role constraints for {side}</summary>
      <p>Each combination must have enough eligible listings. A hybrid counts once per check.
        The checks overlap, so do not sum the rows.</p>
      <ul>{known.groups.map((g,i)=><li key={g.roles} className="border-b py-2">
        <strong>{g.roles} · {g.required} slots</strong> · {g.available} eligible · {flexible.groups[i].available} with flexible unknowns
      </li>)}</ul>
    </details>
    <p><strong>Capacity rank #{rank} of {peers.length}</strong> · {equal} teams at this capacity including {side}</p>
    <p>{covered} teams meet the target · {depends} more depend on unknown roles.</p>
    <p>Ranks use listed capacity across archived teams in this season. Equal capacities share a rank.</p>
    <div className="flex flex-wrap gap-x-4">
      <a className={link} href={entry.side.path}>Inspect roster {side}</a>
      <a className={link} href={entry.side.season.source.url}>ESPN roster {side} via SportsDataverse</a>
    </div>
  </section>;
}
