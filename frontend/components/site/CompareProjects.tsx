"use client";

import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { compareProjects, compareView, comparisonCsv, views, type View } from "@lib/projectComparison";
import { maxProjects, type Entry } from "@lib/projectShelf";
import { changeSteps, type Progress } from "@lib/toolDirectory";
import { control, textLink } from "./PublicDataPage";

const action = buttonVariants({ variant: "outline", className: "min-h-11" });
const field = "grid min-w-0 gap-1";
const input = control + " min-h-11 min-w-0 max-sm:text-base";

export default function CompareProjects({ entries, selected, copy, apply }: {
  entries: Entry[]; selected: Entry; copy: (p: Progress) => void; apply: (p: Progress) => void;
}) {
  const [name, choose] = useState("");
  const [view, filter] = useState<View>("All steps");
  const [confirm, ask] = useState(false);
  const other = entries.find(e => e !== selected && e.name === name);
  const { rows, combined } = compareProjects(selected.project, other?.project ?? { ids: [], done: [] });
  const shown = compareView(rows, view);
  const newlyDone = rows.filter(r => r.a.status === "Open" && r.b.status === "Complete");
  const selectedWithMarks = changeSteps(combined, selected.project.ids);

  return <details className="min-w-0" onToggle={e => { if (!e.currentTarget.open) ask(false); }}>
    <summary className="cursor-pointer py-3 font-medium">Compare saved projects</summary>
    <div className="grid min-w-0 gap-3">
      <label className={field}>Compare against
        <select className={input} value={name} onChange={e => { choose(e.target.value); filter("All steps"); ask(false); }}>
          <option value="">Choose another project</option>
          {entries.filter(e => e !== selected).map(e => <option key={e.name} value={e.name}>{e.name}</option>)}
        </select>
      </label>
      {other && <>
        <p>Selected · {selected.name}<br />Other · {other.name}</p>
        <p>{rows.filter(r => r.shared).length} shared · {rows.filter(r => r.changed).length} progress differences · {rows.filter(r => r.moved).length} position differences</p>
        <label className={field}>Compare steps
          <select className={input} value={view} onChange={e => { filter(e.target.value as View); ask(false); }}>
            {views.map(v => <option key={v}>{v}</option>)}
          </select>
        </label>
        <p role="status">{shown.length ? shown.length + " of " + rows.length + " steps shown" : "No matching steps. Choose another view."}</p>
        {!!shown.length && <>
          <ul className="max-h-72 divide-y overflow-y-auto" tabIndex={0} aria-label="Compared steps">
            {shown.map(r => <li key={r.id} className="py-2">
              <b>{r.title}</b><br />
              Selected · {r.a.position && "#" + r.a.position + " · "}{r.a.status}<br />
              Other · {r.b.position && "#" + r.b.position + " · "}{r.b.status}
            </li>)}
          </ul>
          <a download="sdv-comparison.csv" className={textLink + " inline-flex min-h-11 items-center"}
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(comparisonCsv(shown))}>Download comparison (CSV)</a>
          <p>The CSV includes shown steps and progress without project names.
            To keep a copy, enter a new project name above. Completed steps from either project count as complete.</p>
          <button className={action} disabled={entries.length >= maxProjects}
            onClick={() => copy(changeSteps(combined, shown.map(r => r.id)))}>Save shown steps</button>
        </>}
        {view === "All steps" && !!newlyDone.length && <div className="space-y-2 border-t pt-3">
          <p>Mark {newlyDone.length} shared {newlyDone.length === 1 ? "step" : "steps"} complete in {selected.name}.
            This keeps all other marks and leaves the active toolkit unchanged.</p>
          {confirm ? <>
            <ul className="list-disc pl-4">{newlyDone.map(r => <li key={r.id}>{r.title}</li>)}</ul>
            <div className="flex flex-wrap gap-2">
              <button className={action} onClick={() => ask(false)}>Cancel update</button>
              <button className={action} onClick={() => apply(selectedWithMarks)}>Confirm progress</button>
            </div>
          </> : <button className={action} onClick={() => ask(true)}>Review shared progress</button>}
        </div>}
      </>}
    </div>
  </details>;
}
