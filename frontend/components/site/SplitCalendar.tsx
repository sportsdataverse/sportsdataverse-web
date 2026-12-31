import type { splitCalendar } from "@lib/splitCalendar";

const number = (v:number|null) => v === null ? "Unavailable" : v.toFixed(2);

type Props = {
  periods: { period:string; calendar:ReturnType<typeof splitCalendar> }[];
  settings: { metric:string; span:string; minimum:string };
};

export default function SplitCalendar({periods,settings}:Props) {
  return <div className="space-y-3">
    <h4 className="font-semibold">{settings.metric} over trailing {settings.span}-day blocks</h4>
    <p>End each block on a selected game date and compare its average with the immediately preceding
      {" "}{settings.span} days. Only selected games in the same period count, even when a block extends beyond it.
      Suppress averages below {settings.minimum} measured games. Endpoints can overlap.</p>
    <p>Positive favorable changes mean improvement. The largest favorable change uses the earliest endpoint for ties.</p>
    <div className="grid gap-3 md:grid-cols-2">{periods.map(({period,calendar:c})=>
      <div key={period} className="min-w-0 space-y-2 rounded-md border p-3">
        <h5 className="font-semibold">{period} split · {c.compared} of {c.windows.length} endpoints comparable</h5>
        {c.latest ? <>
          <p>Latest block · {c.latest.start} to {c.latest.end}<br/>
            {c.latest.observed} of {c.latest.games} measured · Mean {number(c.latest.mean)}</p>
          <p>Preceding block · {c.latest.prior_start} to {c.latest.prior_end}<br/>
            {c.latest.prior_observed} of {c.latest.prior_games} measured · Mean {number(c.latest.prior_mean)}</p>
          <p>Latest change {number(c.latest.change)} · Favorable change {number(c.latest.favorable_change)}</p>
          <p>{c.peak ? "Largest favorable change " + number(c.peak.favorable_change) + " ending " + c.peak.end :
            "No comparable blocks. Try a longer span or lower game minimum."}</p>
          <details>
            <summary className="min-h-11 cursor-pointer py-3 font-medium">Inspect {period.toLowerCase()} split windows</summary>
            <ol className="max-h-72 divide-y overflow-y-auto" tabIndex={0} aria-label={period+" split calendar blocks"}>
              {c.windows.map(w=><li key={w.end} className="py-2">
                {w.start} to {w.end} · {w.observed} of {w.games} measured · {w.missing} missing<br/>
                Mean {number(w.mean)} · Prior {number(w.prior_mean)} · Favorable change {number(w.favorable_change)}
              </li>)}
            </ol>
          </details>
        </> : <p>No selected games in this period.</p>}
      </div>)}</div>
  </div>;
}
