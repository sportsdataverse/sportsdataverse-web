"use client";

import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import type { ResearchPlan } from "@lib/researchPlan";
import { blank, combineProgress, researchHandoff, fileLimit, noteLimit, researchBrief, restoreProgress, saveProgress, type Progress } from "@lib/researchProgress";
import { control, panel, textLink } from "./PublicDataPage";

const action = buttonVariants({ variant:"outline", className:"min-h-11 cursor-pointer" });

function download(file: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ResearchChecklist({plan}: {plan: ResearchPlan}) {
  const [work, set] = useState<Progress>(blank);
  const [undo, remember] = useState<Progress | null>(null);
  const [remaining, filter] = useState(false);
  const [pending, preview] = useState<Progress | null>(null);
  const [reading, busy] = useState(false);
  const [error, report] = useState("");
  const {done, notes} = work;
  const name = "sdv-" + plan.team + "-" + plan.season + "-" + plan.topic;
  const left = plan.steps.filter(s => !done.includes(s.id));
  const diff = pending && combineProgress(plan, work, pending);
  const next = left[0];
  function replace(value: Progress) {
    remember(work);
    set(value);
    preview(null);
    filter(false);
  }
  function edit(value: Progress) {
    remember(null);
    set(value);
  }
  async function open(file: File) {
    busy(true);
    preview(null);
    report("");
    try {
      if (file.size > fileLimit) throw new Error();
      preview(restoreProgress(plan, await file.text()));
    } catch {
      report("Choose a saved JSON file up to 64 KiB for this team, study, season and source version. Your work is unchanged.");
    } finally { busy(false); }
  }
  return <section className={panel} aria-label="Research checklist">
    <h2 className="text-xl font-bold">{plan.title}</h2>
    <p className="border-l-2 border-primary pl-3 text-sm">{plan.caution}</p>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p role="status">{done.length} of {plan.steps.length} complete · {left.length ? left.length + " remaining" : "All steps checked"}</p>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={remaining}
        onChange={e => filter(e.target.checked)}/>Remaining only</label>
    </div>
    <p className="text-sm text-muted-foreground">Tools open in a new tab. Check each step yourself after reviewing the evidence.</p>
    {next && <p className="rounded-md bg-muted p-3 text-sm [overflow-wrap:anywhere]">
      Next step · <a href={next.href} className={textLink} rel="noopener noreferrer" target="_blank">{"Open " + next.label}</a>
    </p>}
    <ul className="divide-y text-sm">{(remaining ? left : plan.steps).map(s =>
      <li key={s.id} className="flex items-center">
        <label className="flex size-11 shrink-0 items-center justify-center">
          <input type="checkbox" className="size-4" aria-label={"Complete " + s.label} checked={done.includes(s.id)}
            onChange={e => edit({notes, done:e.target.checked ? [...done,s.id] : done.filter(id => id !== s.id)})}/>
        </label>
        <a href={s.href} className={textLink + " py-3 [overflow-wrap:anywhere]"} rel="noopener noreferrer" target="_blank">{s.label}</a>
      </li>)}</ul>
    <label className="grid gap-2 text-sm font-semibold">Findings and limitations
      <textarea className={control + " min-h-28 font-normal max-sm:text-base"} value={notes}
        maxLength={noteLimit} onChange={e => edit({ done, notes: e.target.value })}/>
    </label>
    <p className="text-sm text-muted-foreground">{noteLimit - notes.length} characters left. Your saved progress and brief include these notes. The public link omits notes and progress.</p>
    <details className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer py-2 font-semibold">Preview brief</summary>
      <p className="py-2">The brief includes every step and your notes. Share only what you intend.</p>
      <pre role="region" tabIndex={0} aria-label="Brief text" className="max-h-80 overflow-auto whitespace-pre-wrap bg-muted p-3 font-sans [overflow-wrap:anywhere]">{researchBrief(plan,work)}</pre>
    </details>
    <div className="flex flex-wrap items-center gap-3">
      <button className={action} onClick={() => download(name+".json",saveProgress(plan,work),"application/json")}>Save progress</button>
      <button className={action} onClick={() => download(name+".txt",researchBrief(plan,work),"text/plain;charset=utf-8")}>Download brief</button>
      {next && <button className={action} onClick={()=>download(name+"-remaining.txt",researchHandoff(plan,work),"text/plain;charset=utf-8")}>Save remaining steps</button>}
      <a className={textLink + " py-3 text-sm"} href={plan.path} target="_blank" rel="noopener noreferrer">Public checklist link</a>
    </div>
    {next && <p className="text-sm">Remaining steps include source links and omit your notes.</p>}
    <fieldset className="min-w-0 space-y-3 border-t pt-3 text-sm" disabled={reading}>
      <label className="grid min-w-0 gap-2">Open saved progress (JSON)
        <input type="file" accept=".json" className="w-full min-w-0 py-2" onChange={e=>{
          const file=e.target.files?.[0];
          e.target.value="";
          if (file) void open(file);
        }}/>
      </label>
      {error && <p role="alert">{error}</p>}
      {pending && diff && <div className="space-y-3 rounded-lg border p-3 [overflow-wrap:anywhere]">
        <h3 className="font-semibold">Compare saved progress</h3>
        <p>{pending.done.length} steps checked in this file · {diff.done.length} of {plan.steps.length} checked if combined</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><p className="font-semibold">Only in file ({diff.added.length})</p>
            {diff.added.map(s => <p key={s.id}>{s.label}</p>)}</div>
          <div><p className="font-semibold">Lost if replaced ({diff.lost.length})</p>
            {diff.lost.map(s => <p key={s.id}>{s.label}</p>)}</div>
        </div>
        {pending.notes === notes ? <p>Notes match.</p> : <>
          <p className="font-semibold">Notes in file</p>
          <p className="max-h-48 overflow-y-auto whitespace-pre-wrap" tabIndex={0}>{pending.notes || "No saved notes."}</p>
          <p>Replacing overwrites your notes. Combining appends distinct notes from the file.</p>
        </>}
        {diff.overflow > 0 && <p role="alert">Combined notes exceed the limit by {diff.overflow} characters. Shorten your notes or combine checks only.</p>}
        <div className="flex flex-wrap gap-3">
        <button className={action} disabled={diff.overflow > 0} onClick={()=>replace({done:diff.done,notes:diff.notes})}>Combine progress</button>
        {diff.added.length > 0 && pending.notes !== notes && <button className={action} onClick={()=>replace({done:diff.done,notes})}>Combine checks only</button>}
        <button className={action} onClick={()=>replace(pending)}>Replace progress</button>
        <button className={action} onClick={()=>preview(null)}>Cancel</button></div>
      </div>}
      <div className="flex flex-wrap gap-3">
        <button className={action} disabled={!done.length && !notes} onClick={()=>replace(blank)}>Clear progress</button>
        {undo && <button className={action} onClick={()=>{edit(undo);preview(null);filter(false);}}>Undo</button>}
      </div>
    </fieldset>
  </section>;
}
