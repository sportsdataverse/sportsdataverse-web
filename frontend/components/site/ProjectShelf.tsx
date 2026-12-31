"use client";

import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { byId, type Progress } from "@lib/toolDirectory";
import { combineProjects, maxProjects, projectName, readShelf, type Entry } from "@lib/projectShelf";
import CompareProjects from "./CompareProjects";
import { reorderLibrary } from "@lib/projectComparison";
import LibraryTransfer from "./LibraryTransfer";
import { control } from "./PublicDataPage";

const key = "sdv:toolkit-library:v1";
const action = buttonVariants({ variant: "outline", className: "min-h-11" });
const unavailable = "Storage is unavailable. Download your progress instead.";

export default function ProjectShelf({ project, open }: { project: Progress; open: (project: Progress) => void }) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [selected, choose] = useState("");
  const [confirm, ask] = useState<"Replace" | "Delete" | null>(null);
  const [message, say] = useState("");
  const entry = entries?.find(e => e.name === selected);

  function refresh() {
    ask(null);
    choose("");
    try {
      const raw = localStorage.getItem(key);
      const list = readShelf(raw);
      setEntries(list);
      setSnapshot(raw);
      say(list ? (list.length ? "Library loaded." : "No named projects yet.") : "Cannot read this library. Saved data unchanged.");
    } catch {
      setEntries(null);
      say(unavailable);
    }
  }

  function write(next: Entry[], pick: string, status: string) {
    ask(null);
    try {
      if (localStorage.getItem(key) !== snapshot) {
        refresh();
        say("Library changed. Check the latest list before trying again.");
        return;
      }
      const raw = JSON.stringify(next);
      localStorage.setItem(key, raw);
      setSnapshot(raw);
      setEntries(next);
      choose(pick);
      setName("");
      say(status);
    } catch {
      say(unavailable);
    }
  }

  function save(rename: boolean, source = project) {
    if (!entries) return;
    const label = projectName(name);
    if (!label) return say("Enter a name with 1 to 48 visible characters.");
    if (entries.some(e => (!rename || e !== entry) && e.name.toLowerCase() === label.toLowerCase()))
      return say("Name in use. Choose a new name or replace a saved project.");
    if (rename && entry) {
      write(entries.map(e => e === entry ? { ...entry, name: label } : e), label, "Project renamed.");
    } else if (entries.length < maxProjects && source.ids.length) {
      write([...entries, { name: label, project: source }], label, "Project saved.");
    }
  }

  function restore(saved: Progress, merge: boolean) {
    ask(null);
    open(merge ? combineProjects(project, saved) : saved);
    say(merge ? "Lists combined. Completion marks from either list are kept." : "Project opened.");
  }

  return <details className="min-w-0 basis-full text-sm [overflow-wrap:anywhere]"
    onToggle={e => { if (e.currentTarget.open) refresh(); }}>
    <summary className="cursor-pointer py-3 font-medium">Named projects on this device</summary>
    <p>Keep up to {maxProjects} separate toolkits with progress. Names stay in this browser. Changes require a new save or replacement.</p>
    {entries && <div className="grid min-w-0 gap-3 pt-3">
      <label className="grid min-w-0 gap-1">Project name
        <input className={control + " min-h-11 min-w-0 max-sm:text-base"} value={name} maxLength={48} autoComplete="off"
          onChange={e => { setName(e.target.value); ask(null); say(""); }} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={action} disabled={!project.ids.length || entries.length >= maxProjects}
          onClick={() => save(false)}>Save as new</button>
        {entry && <button className={action} onClick={() => save(true)}>Rename selected</button>}
      </div>
      {entries.length >= maxProjects && <p>Library full. Replace or delete a saved project to make room for changes.</p>}
      {!!entries.length && <label className="grid min-w-0 gap-1">Saved projects ({entries.length})
        <select className={control + " min-h-11 min-w-0 max-sm:text-base"} value={selected}
          onChange={e => { choose(e.target.value); ask(null); say(""); }}>
          <option value="">Choose a project</option>
          {entries.map(e => <option key={e.name} value={e.name}>{e.name} · {e.project.done.length}/{e.project.ids.length}</option>)}
        </select>
      </label>}
      {entry && !confirm && <>
        <p>Enter a new name to copy this saved project. A template starts with every step open.</p>
        <div className="flex flex-wrap gap-2">
          <button className={action} disabled={entries.length >= maxProjects}
            onClick={() => save(false, entry.project)}>Duplicate selected</button>
          <button className={action} disabled={entries.length >= maxProjects}
            onClick={() => save(false, { ids: entry.project.ids, done: [] })}>Copy as template</button>
        </div>
        {entries.length > 1 && <>
          <div className="flex flex-wrap gap-2">
            {([-1, 1] as const).map(delta => <button key={delta} className={action}
              disabled={!entries[entries.indexOf(entry) + delta]}
              onClick={() => write(reorderLibrary(entries, entry, delta), selected, "Project order saved.")}>
              {delta === -1 ? "Move earlier" : "Move later"}
            </button>)}
          </div>
          <CompareProjects key={JSON.stringify([snapshot, selected])} entries={entries} selected={entry}
            copy={p => save(false, p)} apply={next => write(
              entries.map(e => e === entry ? { ...e, project: next } : e), selected, "Shared progress saved."
            )}/>
        </>}
      </>}
      {!confirm && <LibraryTransfer key={snapshot} entries={entries} selected={entry}
        restore={next => write(next, selected, "Library imported. Active toolkit unchanged.")}/>}
      {entry && <>
        <p>{entry.name} · {entry.project.done.length} of {entry.project.ids.length} saved steps complete</p>
        <ol className="list-decimal pl-6">{entry.project.ids.map(id =>
          <li key={id}>{byId.get(id)!.title}{entry.project.done.includes(id) && " · Complete"}</li>)}</ol>
        {confirm ? <>
          <p>{confirm === "Delete" ? "Delete this saved project?" : "Replace this saved project with your current toolkit?"} This cannot be undone.</p>
          <div className="flex flex-wrap gap-2">
            <button className={action} onClick={() => ask(null)}>Cancel</button>
            <button className={action} disabled={confirm === "Replace" && !project.ids.length} onClick={() =>
              confirm === "Delete" ? write(entries.filter(e => e !== entry), "", "Saved project deleted.") :
                write(entries.map(e => e === entry ? { ...e, project } : e), entry.name, "Saved project updated.")}>
              Confirm {confirm.toLowerCase()}</button>
          </div>
        </> : <div className="flex flex-wrap gap-2">
          <button className={action} onClick={() => restore(entry.project, false)}>Open project</button>
          <button className={action} onClick={() => restore(entry.project, true)}>Combine lists</button>
          <button className={action} disabled={!project.ids.length} onClick={() => ask("Replace")}>Replace saved</button>
          <button className={action} onClick={() => ask("Delete")}>Delete saved</button>
        </div>}
      </>}
    </div>}
    <button className="min-h-11 underline" onClick={refresh}>Refresh library</button>
    <p role="status">{message}</p>
  </details>;
}
