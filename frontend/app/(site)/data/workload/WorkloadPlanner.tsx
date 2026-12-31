"use client";

import { useState } from "react";
import { control, panel, textLink } from "@components/site/PublicDataPage";
import SquareSeries from "@components/site/SquareSeries";
import { buttonVariants } from "@components/ui/buttonVariants";
import { fmtCalls as fmt } from "@lib/tiers";
import { dailyCsv, example, jobCsv, minuteCsv, minutes, model, patterns, views, type Schedule, type Workload } from "@lib/workload";

const input = control + " min-w-0 min-h-11 max-sm:text-base";
const field = "grid min-w-0 gap-1 text-sm";
const link = textLink + " inline-flex min-h-11 items-center";
const data = "data:text/csv;charset=utf-8,";

function MinuteReview({ report }: { report: Workload }) {
  const { current, best } = report;
  const [date, choose] = useState((current.days.find(d => d.over) ?? current.first).date);
  const [view, filter] = useState<string>(current.over ? views[0] : views[2]);
  const rows = minutes(report, date, view);
  return <section className={panel} aria-labelledby="minutes">
    <h2 id="minutes" className="text-xl font-bold">Minute by minute</h2>
    <p>Monthly excess calls · {fmt(current.excess)} current → {fmt(best.excess)} suggested.
      Each minute contributes only the calls above its limit.</p>
    <div className="flex flex-wrap gap-3">
      <label className={field}>Review date (UTC)
        <select className={input} value={date} onChange={e => choose(e.target.value)}>
          {current.days.map(d => <option key={d.date} value={d.date}>{d.date} · {d.over} over</option>)}
        </select>
      </label>
      <label className={field}>Minutes in either schedule
        <select className={input} value={view} onChange={e => filter(e.target.value)}>
          {views.map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
    </div>
    <p role="status">{rows.length ? "Showing " + Math.min(12, rows.length) + " of " + rows.length + " matching minutes in UTC." : "No matching minutes. Try another date or All starts."}</p>
    <ol className="divide-y text-sm">
      {rows.slice(0, 12).map(r => <li className="py-2" key={r.minute_utc}>
        <b>{r.minute_utc} · {r.calls} → {r.suggested_calls} calls</b> · Excess {r.excess} → {r.suggested_excess}<br />
        Current · {r.jobs || "No starts"}<br />Suggested · {r.suggested_jobs || "No starts"}
      </li>)}
    </ol>
    {rows.length > 0 && <a className={link} download="workload-minutes.csv" href={data + encodeURIComponent(minuteCsv(rows))}>Download matching minutes (CSV)</a>}
  </section>;
}

function Results({ report }: { report: Workload }) {
  const { current, best, budget, breakdown, rate } = report;
  const shortage = current.days.find(d => d.remaining < 0);
  return <section className="space-y-4 tabular-nums" aria-label="Schedule comparison">
    <div className={panel}>
      <h2 className="text-xl font-bold">{fmt(current.total)} of {fmt(budget)} monthly calls</h2>
      <p>{shortage ? fmt(current.total - budget) + " over budget · first exceeded on " + shortage.date
        : fmt(budget - current.total) + " calls left"}. Shifting start times keeps the monthly total unchanged.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {[current, best].map((r, i) => <div key={i} className="border-l-2 border-primary pl-3">
          <h3 className="font-semibold">{i ? "Suggested" : "Current"} · {fmt(r.peak)} peak calls/min</h3>
          <p>{fmt(r.over)} minutes above {fmt(rate)} calls/min</p>
          <p className="text-sm">First peak · {r.first.date} {r.first.firstPeak} UTC</p>
        </div>)}
      </div>
      <p>{best.gap ? "Use a " + best.gap + " min delay per successive enabled job."
        : "No tested delay improves this schedule."}
        {best.over > 0 && " Reduce calls per run or split a burst across minutes."}</p>
      <SquareSeries label="job" metric="Monthly calls" rows={breakdown.map(j => ({ job: j.name, "Monthly calls": j.monthly }))} />
      <ul className="divide-y text-sm">
        {breakdown.map(j => <li key={j.name} className="py-2">
          <b>{j.name}</b> · {j.active} active days · {fmt(j.monthly)} calls · Start at <b>{j.proposed} UTC</b>
        </li>)}
      </ul>
      <div className="flex flex-wrap gap-x-5">
        <a className={link} download="workload-days.csv" href={data + encodeURIComponent(dailyCsv(report))}>Download days (CSV)</a>
        <a className={link} download="workload-jobs.csv" href={data + encodeURIComponent(jobCsv(report))}>Download jobs (CSV)</a>
      </div>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Daily peaks and balances</summary>
        <ul className="divide-y text-sm">
          {current.days.map((d, i) => <li key={d.date} className="py-2">
            <b>{d.date}</b> · {fmt(d.calls)} calls · {fmt(d.remaining)} remaining<br />
            Peak per minute {fmt(d.peak)} → {fmt(best.days[i].peak)} · Minutes over {fmt(d.over)} → {fmt(best.days[i].over)}
          </li>)}
        </ul>
      </details>
    </div>
    <MinuteReview report={report} />
    <p className="text-sm">The first enabled job stays fixed. We try equal delays of 0 to 60 minutes, once for the second job
      and twice for the third, skipping shifts across midnight. We minimize minutes over the limit, then peak calls, then delay.
      Calls count together in the start minute. Rolling limits and traffic from other jobs may differ.</p>
  </section>;
}

export default function WorkloadPlanner() {
  const [schedule, set] = useState(example);
  const [result, show] = useState<ReturnType<typeof model> | null>(null);
  function edit(next: Schedule) {
    set(next);
    show(null);
  }
  return <>
    <form className={panel} onSubmit={e => { e.preventDefault(); show(model(schedule)); }}>
      <h2 className="text-xl font-bold">Calendar month in UTC</h2>
      <p className="text-sm">Enter available calls after reserves. Include retries in each run. Use the{" "}
        <a className={textLink} href="/data/budget">job budget</a> to estimate calls from rows.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className={field}>Month (YYYY-MM)
          <input className={input} value={schedule.month} onChange={e => edit({ ...schedule, month: e.target.value })} />
        </label>
        {(["budget", "rate"] as const).map(k => <label className={field} key={k}>
          {k === "budget" ? "Monthly calls" : "Calls per minute"}
          <input className={input} value={schedule[k]} inputMode="numeric" onChange={e => edit({ ...schedule, [k]: e.target.value })} />
        </label>)}
      </div>
      {schedule.jobs.map((job, i) => {
        const update = (key: keyof typeof job, value: string) =>
          edit({ ...schedule, jobs: schedule.jobs.map((j, k) => k === i ? { ...j, [key]: value } : j) });
        return <fieldset key={i} className="grid min-w-0 gap-3 border-t pt-2 sm:grid-cols-2 lg:grid-cols-5">
          <legend className="pr-3 font-bold">Job {"ABC"[i]}</legend>
          <label className={field}>Active days
            <select className={input} value={job.pattern} onChange={e => update("pattern", e.target.value)}>
              {patterns.map(p => <option key={p}>{p}</option>)}
            </select>
          </label>
          {job.pattern !== "Off" && <>
            <label className={field}>First run (UTC)
              <input className={input} type="time" value={job.start} onChange={e => update("start", e.target.value)} />
            </label>
            {(["calls", "runs", "interval"] as const).map(k => <label className={field} key={k}>
              {{ calls: "Calls per run", runs: "Runs per active day", interval: "Interval (minutes)" }[k]}
              <input className={input} inputMode="numeric" value={job[k]} onChange={e => update(k, e.target.value)} />
            </label>)}
          </>}
        </fieldset>;
      })}
      <div className="flex flex-wrap gap-3">
        <button className={buttonVariants({ className: "min-h-11" })}>Compare starts</button>
        <button type="button" className={buttonVariants({ variant: "outline", className: "min-h-11" })} onClick={() => edit(example)}>Reset example</button>
      </div>
      <p role="status">{typeof result === "string" ? result : result && "Comparison ready below."}</p>
    </form>
    {result && typeof result !== "string" && <Results report={result} />}
  </>;
}
