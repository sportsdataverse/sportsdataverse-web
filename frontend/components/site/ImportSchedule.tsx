"use client";

import { useState } from "react";
import { scheduleExample, schedule, runSheet, type Schedule } from "@lib/importSchedule";
import { fmtCalls } from "@lib/tiers";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";

const fields = {
  start: ["First reset (UTC)", "date"], deadline: ["Deadline (inclusive)", "date"],
  from: ["Open (UTC)", "time"], to: ["Close (UTC)", "time"],
  outage: ["Blackout starts (optional)", "datetime-local"], resume: ["Resume at (UTC)", "datetime-local"],
  first: ["Source A rows"], second: ["Source B rows"], memory: ["Shared memory (MiB)"],
  bytes: ["Bytes per row"], page: ["Rows per call"], allowance: ["Calls per cycle"],
  recurring: ["Recurring calls per cycle"], fail: ["Failed chunk on A"],
} as const;

function Planner() {
  const [plan, edit] = useState(scheduleExample);
  const [report, show] = useState<ReturnType<typeof schedule>>();
  function change(input: Schedule) {
    edit(input);
    show(undefined);
  }
  return <>
    <p>Start at a monthly reset. Recurring calls take priority each cycle and unused capacity expires.
      Source B runs alongside A with half the memory each. Set B to zero for a single source.</p>
    <p className="text-sm">Allow one minute per call per source. Each round waits for both downloads.
      A chunk must fit in memory and finish before closing or a blackout. Model one failed chunk by number
      to repeat all its calls, or use zero for a clean run.</p>
    <form className="space-y-3" onSubmit={e => { e.preventDefault(); show(schedule(plan)); }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(Object.keys(fields) as (keyof typeof fields)[]).map(k => {
          const [name, type] = fields[k];
          return <label key={k} className="grid min-w-0 gap-1 text-sm">{name}
            <input className={control + " min-h-11 min-w-0 max-sm:text-base"} type={type ?? "text"}
              inputMode={type ? undefined : "numeric"} value={plan[k]} onChange={e => change({ ...plan, [k]: e.target.value })} />
          </label>;
        })}
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={plan.weekdays} onChange={e => change({ ...plan, weekdays: e.target.checked })} />
        Weekdays only
      </label>
      <button className={buttonVariants({ className: "min-h-11" })}>Plan imports</button>
    </form>
    {typeof report === "string" ? <p role="alert">{report}</p> : report && <>
      <div role="status" className="space-y-2 tabular-nums">
        <h3 className="text-lg font-semibold">{report.remaining
          ? fmtCalls(report.remaining) + " rows miss the deadline" : "Complete by " + report.finish.replace("T", " ") + " UTC"}</h3>
        <p>Up to {fmtCalls(report.rows)} rows per chunk · {report.runs.length} starts · {fmtCalls(report.calls)} calls,
          including {report.lostCalls} spent on failed work · {report.period} billing cycles</p>
        <p>Weekends skipped · {report.weekends} days. Blackout interruptions · {report.skipped}.
          Days blocked by quota · {report.blocked}.</p>
        {!!report.remaining && <p>{report.blocked ? "Allow more calls after recurring work or extend past the next reset."
          : "Too few complete chunks fit. Widen the daily window or extend the deadline."}</p>}
      </div>
      {!!report.runs.length && <>
        <ol className="divide-y text-sm">
          {report.runs.slice(0, 6).map((r, i) => <li className="py-2" key={i}>
            {r.start_utc.replace("T", " ")} UTC · {r.source}{r.chunk} · {fmtCalls(r.rows)} rows · {r.calls} calls · {r.result}
          </li>)}
        </ol>
        <a className={textLink + " inline-flex min-h-11 items-center"} download="import-runs.csv"
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(runSheet(report.runs))}>
          Download all scheduled starts (CSV)
        </a>
      </>}
    </>}
  </>;
}

export default function ImportSchedule() {
  const [open, set] = useState(false);
  return <details className={panel} onToggle={e => { if (e.currentTarget.open) set(true); }}>
    <summary className="cursor-pointer py-2 font-semibold">Schedule historical imports</summary>
    {open && <Planner />}
  </details>;
}
