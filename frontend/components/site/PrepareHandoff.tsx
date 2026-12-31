"use client";

import { useState } from "react";
import { packageBytes, prepareHandoff, writeHandoff } from "@lib/projectHandoff";
import { readShelf, type Entry } from "@lib/projectShelf";
import { byId } from "@lib/toolDirectory";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";

function setup(id: string) {
  if (byId.get(id)?.input === "Local files") return "attach inputs again and reselect fields";
  if (id === "research") return "reopen the separate checklist file";
  if (id === "practice") return "restart the local practice session";
  if (id === "workload" || id === "budget") return "reenter schedule and plan settings";
  if (id === "sql") return "restore your query separately";
  return "reapply any filters";
}

const examples: Entry[] = [
  { name: "Season guide", project: { ids: ["catalog", "research"], done: ["catalog"] } },
  { name: "File review", project: { ids: ["reconcile"], done: [] } },
];

export default function PrepareHandoff() {
  const [entries, select] = useState(examples);
  const [notes, edit] = useState("");
  const [suffix, rename] = useState(true);
  const [publicOnly, restrict] = useState(true);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [file, download] = useState("");
  const value = prepareHandoff(entries, notes, suffix, publicOnly);
  const count = value.projects.length;
  function clear() { download(""); warn(""); }

  function load() {
    clear();
    try {
      const saved = readShelf(localStorage.getItem("sdv:toolkit-library:v1"));
      select(saved ?? []);
      if (!saved?.length) warn("No readable named projects. Save a project in your toolkit first.");
    } catch {
      select([]);
      warn("Browser storage unavailable.");
    }
  }

  return <details className={panel + " [overflow-wrap:anywhere]"}>
    <summary className="cursor-pointer py-2 font-semibold">Prepare a project handoff</summary>
    <p>Preview a transfer without changing either library. The package includes step order and completion.
      Tool filters, local files, research drafts and browser settings need manual setup.</p>
    <fieldset className="min-w-0 space-y-3" disabled={busy} onChange={clear}>
      <p>Source · {entries === examples ? "Sample projects" : "Saved projects on this device"}</p>
      <button className={textLink + " min-h-11"} onClick={load}>Read saved library</button>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={publicOnly} onChange={e => restrict(e.target.checked)} />
        Public only · omit projects requiring files, replace names and drop notes
      </label>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={suffix} onChange={e => rename(e.target.checked)} />
        Suggest a numbered copy when a name is already in use
      </label>
      {!publicOnly && <label className="block">Recipient notes (exclude passwords, keys and file paths)
        <textarea className={control} maxLength={2000} value={notes} onChange={e => edit(e.target.value)} />
      </label>}
      <div className="space-y-2 rounded border p-3">
        <h3 className="font-semibold">Package preview · {count} of {entries.length} projects</h3>
        {value.projects.map(e => <div key={e.name}>
          <b>{e.name}</b>
          <ol className="list-inside list-decimal">{e.project.ids.map(id =>
            <li key={id}>{byId.get(id)?.title} · {e.project.done.includes(id) ? "complete" : "open"} · {setup(id)}</li>)}</ol>
        </div>)}
        <p>Required files · {value.slots.length}</p>
        {value.slots.map(slot => <p key={slot.id}>{slot.id} · {slot.project} · {byId.get(slot.tool)?.title}</p>)}
        <p className="whitespace-pre-wrap">Included notes · {value.notes || "None"}</p>
        {count > 0 && <p>Expected size · {packageBytes(value)} bytes with SHA-256 checksum</p>}
      </div>
      <h3 className="font-semibold">Recipient checklist</h3>
      <ol className="list-inside list-decimal">
        <li>Save a library backup and allow browser storage on the receiving device.</li>
        <li>Transfer listed files separately in tool order. For paired files, send the baseline first.</li>
        <li>Inspect the handoff and check duplicate names before restoring. Reapply filters and settings manually.</li>
      </ol>
      <button disabled={!count} className={buttonVariants({ className: "min-h-11" })} onClick={async () => {
        clear();
        wait(true);
        try { download(await writeHandoff(value)); }
        catch (err) { warn(err instanceof Error ? err.message : "Handoff unavailable."); }
        finally { wait(false); }
      }}>Create transfer file</button>
    </fieldset>
    {error && <p role="alert">{error}</p>}
    {file && <a className={textLink + " inline-flex min-h-11 items-center"} download="project-handoff.json"
      href={"data:application/json;charset=utf-8," + encodeURIComponent(file)}>Download project handoff</a>}
  </details>;
}
