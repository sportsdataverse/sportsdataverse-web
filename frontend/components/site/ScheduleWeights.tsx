import { cap, scheduleWeights } from "@lib/scheduleWeights";
import { panel, textLink } from "./PublicDataPage";

const fmt = (n: number | null) => n === null ? "Unavailable" : n.toFixed(2);

export default function ScheduleWeights({ games, first, second, href }: {
  games: Parameters<typeof scheduleWeights>[0]; first: string; second: string; href: string;
}) {
  if (!games.length) return <p>No games qualify for schedule adjustment.</p>;
  const data = scheduleWeights(games,first);
  const largest = data.omissions[0];
  return <section className={panel + " text-sm tabular-nums"}>
    <h2 className="text-xl font-bold">Adjust for the schedule</h2>
    <p>Use both teams’ eligible games before pairing. Start date, strength and individual rest filters apply.
      Venue matching, same-band agreement and day limits only constrain pairs. Read each comparison in {first}, {second} order.</p>
    <p>Raw margins · {fmt(data.left.margin)} ({data.left.count} games) and {fmt(data.right.margin)} ({data.right.count} games).
      Gap {fmt(data.raw)} points per game.</p>
    <p>Each shared group gets the same share for both teams, proportional to its combined games.
      One-sided groups receive zero weight. Lower effective counts indicate more concentration or fewer usable games.
      The capped estimate limits each group’s average count to {cap} times its smaller count before rescaling shares.</p>
    <div className="grid gap-3 md:grid-cols-2">
      {data.models.map(m => <div className="min-w-0 space-y-1 rounded-md bg-muted p-3" key={m.dimension + m.capped}>
        <h3 className="font-bold">{m.dimension}{m.capped && " · capped"}</h3>
        <p>Gap {fmt(m.gap)} · Margins {fmt(m.a)} and {fmt(m.b)}</p>
        <p>Effective games {fmt(m.firstEffective)} and {fmt(m.secondEffective)}</p>
        <details>
          <summary className="cursor-pointer py-3 font-medium">Group weights · {m.rows.filter(r=>!r.weight).length} one-sided</summary>
          <p>Each contribution adds the group average times its share to the adjusted margin.</p>
          <ul className="divide-y">{m.rows.map(r => <li key={r.group} className="py-2">
            <strong>{r.group}</strong> · {r.first_n} and {r.second_n} games<br/>
            {r.weight ? <>{(r.weight * 100).toFixed(2)}% · Contributions {fmt(r.first_contribution)} and {fmt(r.second_contribution)}</>
              : "One-sided · excluded"}
          </li>)}</ul>
        </details>
      </div>)}
    </div>
    {data.restMix !== null ? <p>On groups shared across all three dimensions, the venue gap of {fmt(data.baseline)} splits into
      {" "}{fmt(data.restMix)} from rest mix and {fmt(data.models[2].gap)} within rest bands, before rounding.</p> :
      <p>No shared venue and rest groups. Try a longer interval.</p>}
    <p>{largest ? <>Largest change in the uncapped three-way gap · omit {largest.code} for a gap of {fmt(largest.gap)}
      {" "}(change {fmt(largest.change)}).</> : "Too few opponents for a three-way omission check."}</p>
    <a className={textLink + " inline-flex min-h-11 items-center"} href={href} download>Download schedule weights CSV</a>
  </section>;
}
