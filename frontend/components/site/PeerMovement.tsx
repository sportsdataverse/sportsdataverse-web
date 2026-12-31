import { peerMovement } from "@lib/peerMovement";
import { panel } from "./PublicDataPage";

const signed = (value: number, digits = 0) => Number(value.toFixed(digits)).toLocaleString("en-US", {
  signDisplay: "exceptZero", maximumFractionDigits: digits,
});
const list = (codes: string[]) => codes.length ? codes.length + " (" + codes.join(", ") + ")" : "0";

export default function PeerMovement({ series, code, ascending, percentages }: {
  series: Parameters<typeof peerMovement>[0]; code: string; ascending: boolean; percentages: boolean;
}) {
  const moves = peerMovement(series, code, ascending);
  return <section className={panel + " tabular-nums"}>
    <h2 className="text-xl font-bold">What moved {code}’s rank?</h2>
    <p>{ascending ? "Smaller" : "Larger"} values rank higher. Positive places mean a gain.
      Ties share a rank before rounding. Each team strictly ahead adds one place to your rank.</p>
    <p className="text-sm">The adjusted change subtracts the change in the eligible league mean from the team’s raw change.
      {percentages && " Both changes use percentage points."}</p>
    {moves.map(m => <section key={m.end} className="space-y-2 border-t pt-3">
      <h3 className="font-semibold">{m.start} to {m.end}</h3>
      {m.league ? <>
        <p>Raw change {signed(m.league.raw, 3)} · League-adjusted {signed(m.league.adjusted, 3)}</p>
        {m.erased && <p className="font-semibold">The league rank gain disappears with fixed peers.</p>}
        {m.crossing && <p>{m.crossing} the common cohort median.</p>}
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          {([["Eligible league", m.league], ["Common cohort", m.fixed]] as const).map(([group, move]) =>
            <div key={group} className="space-y-1">
              <h4 className="font-bold">{group}{move && " · Places gained " + signed(move.gain)}</h4>
              {move ? <>
                <p>+ No longer ahead, still eligible · {list(move.passed)}</p>
                <p>+ Departures from above · {list(move.exits)}</p>
                <p>− Moved ahead, still eligible · {list(move.lost)}</p>
                <p>− New qualifiers above · {list(move.entries)}</p>
                <p>Joined the tie · {list(move.tied)}<br/>Left the tie · {list(move.untied)}</p>
              </> : <p>Team outside the common cohort.</p>}
            </div>)}
        </div>
      </> : <p>Team below the minimum in at least one of these seasons. No rank change calculated.</p>}
    </section>)}
  </section>;
}
