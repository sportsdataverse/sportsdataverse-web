"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { control, panel, textLink } from "./PublicDataPage";
import SquareSeries from "./SquareSeries";
import ProjectEconomics from "@components/site/ProjectEconomics";
import type { DisplayPlan } from "@lib/planCatalog";
import { fmtCalls as fmt } from "@lib/tiers";
import { demandFields, projectCsv, projectForecast, readDemand, type Demand, type Schedule } from "@lib/projectForecast";

const when = (month: number | null) => month === null ? "within limits" : "month " + month;

export default function ProjectForecast({ plans, schedule }: { plans: DisplayPlan[]; schedule: Schedule }) {
  const [demand, choose] = useState<Demand>();
  const [message, report] = useState("");
  const forecasts = demand && plans.map(plan => projectForecast(plan, schedule, demand));
  return <>
    <form className={panel + " text-sm"} onChange={() => { choose(undefined); report(""); }}
      onSubmit={e => {
        e.preventDefault();
        try { choose(readDemand(new FormData(e.currentTarget))); }
        catch (error) { report(error instanceof Error ? error.message : "Check project assumptions."); }
      }}>
      <h2 className="text-xl font-semibold">Project growth</h2>
      <p>Each month after the first adds the same number of projects. A group of projects can run the full schedule once
        if the requests are identical. A partial group also needs one full schedule.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Object.entries(demandFields).map(([key, [label, min, max, value]]) =>
          <label key={key} className="grid min-w-0 gap-1">{label}
            <input className={control + " min-h-11 min-w-0 max-sm:text-base"} type="number" inputMode="numeric"
              min={min} max={max} required name={key} defaultValue={value}/>
          </label>)}
      </div>
      <p>Include existing traffic and its retries once per month. Other peak calls fall in the same minute as one run
        of every active job for every group. This checks capacity, not scheduling. Editing these inputs clears the cost comparison.</p>
      <Button type="submit">Forecast usage</Button>
      {message && <p role="alert">{message}</p>}
    </form>
    {demand && forecasts && <>
      <section className={panel + " text-sm tabular-nums"}>
        <h2 className="text-xl font-semibold">When will usage reach a limit?</h2>
        <p role="status">{demand.months} months · {demand.projects} starting projects · {demand.sharing} projects per refresh</p>
        <SquareSeries label="plan" metric="Calls avoided" rows={forecasts.map(r => ({ plan: r.plan.label, "Calls avoided": r.saved }))}/>
        <p>First excess means the first month above a limit after the reserve. Negative amounts show the shortfall.
          Calls avoided compare requested demand across the full period, including demand that might be blocked.</p>
        <a className={textLink + " inline-flex min-h-11 items-center"} download="project-usage.csv"
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(projectCsv(forecasts, schedule, demand))}>Download monthly usage (CSV)</a>
        <div className="grid items-start gap-3 md:grid-cols-2">
          {forecasts.map(r => <section className="min-w-0 space-y-2 rounded-md border p-3" key={r.plan.name}>
            <h3 className="text-lg font-semibold">{r.plan.label}</h3>
            <p>{r.plan.audience}</p>
            <p>{fmt(r.capacity)} calls per month · {fmt(r.rate)} per minute · {fmt(r.size)} rows per page</p>
            <p>Independent · {fmt(r.independentLimit)} projects fit · {when(r.firstDirect)}</p>
            <p>Shared · {fmt(r.sharedLimit)} projects fit · {r.binding} limit binds first.</p>
            <p>Shared monthly quota · {when(r.firstMonthly)}<br/>Shared peak minute · {when(r.firstMinute)}</p>
            <details>
              <summary className="min-h-11 cursor-pointer py-2 font-semibold">{r.plan.label} monthly detail</summary>
              <ol className="divide-y">{r.months.map(m => <li className="py-2 wrap-anywhere" key={m.month}>
                <b>Month {m.month}</b> · {m.projects} projects · {m.groups} refresh groups
                <p>Independent · {fmt(m.direct)} calls · {fmt(m.directPeak)} peak</p>
                <p>Shared · {fmt(m.calls)} calls · {fmt(m.peak)} peak</p>
                <p>Remaining · {fmt(m.remaining)} this month · {fmt(m.spare)} at peak</p>
              </li>)}</ol>
            </details>
          </section>)}
        </div>
      </section>
      <ProjectEconomics reports={forecasts}/>
    </>}
  </>;
}
