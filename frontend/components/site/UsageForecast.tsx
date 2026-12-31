"use client";

import { useState } from "react";
import type { UsageSeries } from "@lib/usageReplay";
import { baseline, forecast, type Policy } from "@lib/usageForecast";
import { fmtCalls } from "@lib/tiers";
import { control } from "./PublicDataPage";
import SquareSeries from "./SquareSeries";

const fields = {
  budget: "Monthly allowance", reserve: "Reserve calls", daily: "Daily ceiling",
  effective: "Change from", percent: "Daily scale (%)", backfill: "One-time import calls", date: "Import on",
};

function Comparison({ window }: { window: NonNullable<ReturnType<typeof baseline>> }) {
  const start = window.days[0].date;
  const [plan, set] = useState<Policy>({
    budget: "2000", reserve: "100", daily: "150", effective: start, percent: "100", backfill: "0", date: start,
  });
  const observed = forecast(window, { ...plan, percent: "100", backfill: "0", effective: start, date: start });
  const proposed = forecast(window, plan);
  return <div className="space-y-4">
    <p>Forecast from reset on {start} through {window.days.at(-1)?.date} UTC.
      Both schedules use {window.count} full days of attempts. Weekdays with fewer than two observations use the overall sample.</p>
    <SquareSeries rows={window.pattern.map((d, i) => ({
      day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i] + (d.specific ? "" : " · pooled"), Calls: d.expected,
    }))} metric="Calls" label="day" />
    <p className="text-sm">Scale recurring calls from the chosen day. Use 100% to keep the pattern.
      Limits are examples. The daily ceiling is your own scheduling constraint.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {(Object.keys(fields) as (keyof Policy)[]).map(key => <label className="grid min-w-0 gap-1 text-sm" key={key}>
        {fields[key]}
        {key === "effective" || key === "date"
          ? <select className={control + " min-h-11 max-sm:text-base min-w-0"} value={plan[key]} onChange={e => set({ ...plan, [key]: e.target.value })}>
            {window.days.map(d => <option key={d.date}>{d.date}</option>)}
          </select>
          : <input inputMode="numeric" className={control + " min-h-11 max-sm:text-base min-w-0"} value={plan[key]} onChange={e => set({ ...plan, [key]: e.target.value })} />}
      </label>)}
    </div>
    {typeof proposed === "string" || typeof observed === "string"
      ? <p role="alert">{typeof proposed === "string" ? proposed : String(observed)}</p>
      : <>
        <div className="grid gap-4 sm:grid-cols-2" role="status">
          {[observed, proposed].map((s, i) => <div key={i} className="border-l-2 border-primary pl-3">
            <h4 className="font-semibold">{i ? "Proposed" : "Unchanged"} · {fmtCalls(s.total)} calls</h4>
            <p>Range {fmtCalls(s.low)}–{fmtCalls(s.high)}</p>
            <p>{s.first ? "First limit exceeded on " + s.first : "Within both limits"}</p>
            <p>{s.consumed ? fmtCalls(s.consumed) + " calls short of keeping the reserve" : "Reserve intact"}</p>
          </div>)}
        </div>
        {+plan.backfill > 0 && <p role="status">{proposed.earliest
          ? "Earliest feasible import on or after your date · " + proposed.earliest
          : "No import day fits the projected month with both limits and reserve."}</p>}
        <p className="text-sm">Estimates round daily means up before scaling. Ranges repeat observed lows or highs.
          Limits and import dates use the central estimate. Actual usage can fall outside this range.</p>
        <details>
          <summary className="cursor-pointer py-3 font-semibold">Daily calls · unchanged → proposed</summary>
          <ol>{proposed.days.map((d, i) => <li key={d.date}>{d.date} · {fmtCalls(observed.days[i].calls)} → {fmtCalls(d.calls)}</li>)}</ol>
        </details>
      </>}
  </div>;
}

export default function UsageForecast({ series }: { series: UsageSeries }) {
  const window = baseline(series);
  return <section className="space-y-3 border-t pt-4" aria-labelledby="usage-forecast">
    <h3 id="usage-forecast" className="text-xl font-bold">Next cycle forecast</h3>
    {window ? <Comparison key={series.reset} window={window} /> : <p>Use a reset year from 1000 to 8999 and at least one complete day of attempts.</p>}
  </section>;
}
