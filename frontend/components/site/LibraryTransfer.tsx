"use client";

import { useRef, useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { backupText, planRestore, policies, readBackup, type Policy } from "@lib/libraryBackup";
import { type Entry } from "@lib/projectShelf";
import { control } from "./PublicDataPage";

const action = buttonVariants({ variant: "outline", className: "min-h-11" });

export default function LibraryTransfer({ entries, selected, restore }: {
  entries: Entry[]; selected?: Entry; restore: (entries: Entry[]) => void;
}) {
  const ticket = useRef(0);
  const [message, say] = useState("");
  const [incoming, review] = useState<Entry[]>([]);
  const [picks, select] = useState<string[]>([]);
  const [policy, choose] = useState<Policy>("Keep local");
  const proposed = planRestore(entries, incoming.filter(e => picks.includes(e.name)), policy);
  const ready = !proposed.excess && proposed.added + proposed.updated > 0;

  function reset() {
    ticket.current++;
    say("");
    review([]);
    select([]);
    choose("Keep local");
  }

  async function read(file: File) {
    reset();
    const id = ticket.current;
    if (!file.size || file.size > 65536) return say("Choose a nonempty library file up to 64 KiB.");
    say("Reading library…");
    try {
      const bytes = await file.arrayBuffer();
      if (id !== ticket.current) return;
      const list = readBackup(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      if (!list) return say("Invalid library. Check the backup version, unique names and tool IDs.");
      review(list);
      select(list.map(e => e.name));
      say("");
    } catch {
      if (id === ticket.current) say("Could not read this library. Choose a UTF-8 JSON backup.");
    }
  }

  return <details className="min-w-0" onToggle={e => { if (!e.currentTarget.open) reset(); }}>
    <summary className="cursor-pointer py-3 font-medium">Transfer saved projects</summary>
    <p>Backups include saved names, ordered steps and completion marks. Save edits first.
      The quick save and active toolkit are separate. Files stay in this browser.</p>
    <div className="flex flex-wrap gap-x-4">
      {!!entries.length && <a className="inline-flex min-h-11 items-center underline" download="sdv-library.json"
        href={"data:application/json;charset=utf-8," + encodeURIComponent(backupText(entries))}>Download library (JSON)</a>}
      {selected && <a className="inline-flex min-h-11 items-center underline" download="sdv-selected.json"
        href={"data:application/json;charset=utf-8," + encodeURIComponent(backupText([selected]))}>Download selected (JSON)</a>}
    </div>
    <label className="grid min-w-0 gap-1 py-2">Import library (JSON, up to 64 KiB)
      <input type="file" accept=".json,application/json" className="min-h-11 w-full min-w-0 rounded-md border p-2"
        onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void read(file);
        }}/>
    </label>
    <p role="status">{message}</p>
    {!!incoming.length && <div className="grid min-w-0 gap-2">
      <fieldset className="min-w-0">
        <legend className="font-semibold">Choose projects to import</legend>
        {incoming.map(({ name, project }) => <label key={name} className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={picks.includes(name)} onChange={e =>
            select(e.target.checked ? [...picks, name] : picks.filter(n => n !== name))}/>
          {name} · {project.done.length}/{project.ids.length}
        </label>)}
      </fieldset>
      <label className="grid min-w-0 gap-1">Matching names
        <select className={control + " min-h-11 min-w-0 max-sm:text-base"} value={policy}
          onChange={e => choose(policies[e.target.selectedIndex])}>
          {policies.map(p => <option key={p}>{p}</option>)}
        </select>
      </label>
      <p>{policy === "Keep local" ? "Skip matching names. Your saved projects stay unchanged." :
        policy === "Combine steps" ? "Append new steps and keep completion marks from either copy." :
          "Replace the steps and progress for matching names. Download a backup first."}</p>
      <p className="font-semibold" role="status">{proposed.added} new · {proposed.updated} updated · {proposed.kept} skipped</p>
      <ul>{proposed.rows.map(r => <li className="py-1" key={r.name}>
        {r.action} · {r.name} · {r.complete}/{r.steps} complete after import
      </li>)}</ul>
      {proposed.excess > 0 && <p role="alert">Over the limit by {proposed.excess}. Deselect new projects to fit 12 slots.</p>}
      <div className="flex flex-wrap gap-2">
        <button className={action} onClick={reset}>Cancel transfer</button>
        <button className={action} disabled={!ready} onClick={() => restore(proposed.result)}>Confirm import</button>
      </div>
    </div>}
  </details>;
}
