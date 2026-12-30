"use client";

import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import type { ResearchPlan } from "@lib/researchPlan";
import { blank, fileLimit, noteLimit, researchBrief, restoreProgress, saveProgress, type Progress } from "@lib/researchProgress";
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
    <p className="text-sm">Notes stay in this tab until you download them. Both downloads include notes. The public link omits notes and progress.</p>
    <div className="flex flex-wrap items-center gap-3">
      <button className={action} onClick={() => download(name+".json",saveProgress(plan,work),"application/json")}>Save progress</button>
      <button className={action} onClick={() => download(name+".txt",researchBrief(plan,work),"text/plain;charset=utf-8")}>Download brief</button>
      <a className={textLink + " py-3 text-sm"} href={plan.path} target="_blank" rel="noopener noreferrer">Public checklist link</a>
    </div>
    <fieldset className="min-w-0 space-y-3 border-t pt-3 text-sm" disabled={reading}>
      <label className="grid min-w-0 gap-2">Open saved progress (JSON)
        <input type="file" accept=".json" className="w-full min-w-0 py-2" onChange={e=>{
          const file=e.target.files?.[0];
          e.target.value="";
          if (file) void open(file);
        }}/>
      </label>
      {error && <p role="alert">{error}</p>}
      {pending && <div className="flex flex-wrap items-center gap-3">
        <p>{pending.done.length} steps checked · {pending.notes.length} note characters</p>
        <button className={action} onClick={()=>replace(pending)}>Replace progress</button>
        <button className={action} onClick={()=>preview(null)}>Cancel</button>
      </div>}
      <div className="flex flex-wrap gap-3">
        <button className={action} disabled={!done.length && !notes} onClick={()=>replace(blank)}>Clear progress</button>
        {undo && <button className={action} onClick={()=>{edit(undo);preview(null);filter(false);}}>Undo</button>}
      </div>
    </fieldset>
  </section>;
}
