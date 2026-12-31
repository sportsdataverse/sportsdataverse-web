"use client";

import { useState } from "react";
import { members, seats, type Seat } from "@lib/sharePractice";
import { moveSeat, simulateMove } from "@lib/seatPractice";
import { panel, control, textLink } from "./PublicDataPage";

export default function SeatPractice() {
  const [actor, setActor] = useState<Seat>("Sky");
  const [from, setFrom] = useState<Seat>("Lin");
  const [to, setTo] = useState<Seat | null>("Sky");
  const [result, setResult] = useState<ReturnType<typeof simulateMove>>(null);
  const plan = moveSeat(actor, from, to);
  const options = members.map(p => <option key={p} value={p}>{p} · {seats[p].club} {seats[p].role}</option>);
  return <section className={panel} aria-labelledby="seat-practice">
    <h2 className="text-xl font-semibold" id="seat-practice">Rehearse a departure</h2>
    <p>Check the projects and scheduled jobs that would need a new maintainer. The North owner can run a local revocation test.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <label>Review as<select className={control} value={actor} onChange={e => {
        setActor(e.target.value as Seat); setResult(null);
      }}>{options}</select></label>
      {plan && <>
        <label>Departing seat<select className={control} value={from} onChange={e => {
          setFrom(e.target.value as Seat); setResult(null);
        }}>{options}</select></label>
        <label>New maintainer<select className={control} value={to ?? ""} onChange={e => {
          setTo((e.target.value || null) as Seat | null); setResult(null);
        }}><option value="">Unassigned</option>{options}</select></label>
      </>}
    </div>
    {!plan ? <p role="status">Only the North owner can inspect the timeline and download results.</p> : <>
      <div aria-live="polite" className="space-y-2">
        <p>Affected projects · {plan.affected.join(", ") || "None"}</p>
        <p>Incoming shares · {plan.activeLinks.join(", ") || "None"}</p>
        {plan.duties.map(d => <p key={d.project}><strong>{d.project}</strong> · {d.job} · shared with {d.sharedWith} · requires {d.required}</p>)}
        {plan.errors.map(error => <p className="font-semibold" key={error}>{error}</p>)}
        {result && <p>Reopened {result.reopened} of {result.tabsChecked} old tabs after removal. Local recheck took {result.elapsedMs.toFixed(3)} ms at browser clock precision.</p>}
        {(!plan.allowed || result) && <p>Test timeline · {(result ?? plan).events.join(" → ")}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="min-h-11 rounded-md border px-3 font-medium disabled:opacity-50"
          disabled={!plan.allowed} onClick={() => setResult(simulateMove(actor, from, to))}>Test seat removal</button>
        {(!plan.allowed || result) && <a className={textLink} download="north-rehearsal.json"
          href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ simulation: true, actor, ...(result ?? plan) }, null, 2))}>
          Download {result ? "test result" : "exceptions"} (JSON)</a>}
      </div>
    </>}
  </section>;
}
