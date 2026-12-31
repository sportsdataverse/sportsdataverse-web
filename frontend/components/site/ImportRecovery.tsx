"use client";

import { useState } from "react";
import { byId } from "@lib/toolDirectory";
import { readCsv, parseCsv } from "@lib/csvProfile";
import {
  libraryKey, previewPackage, recoveryPlan, restoreReport, writeLibrary, type Choices,
} from "@lib/importRecovery";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";

type Preview = Awaited<ReturnType<typeof previewPackage>> & { snapshot: string | null; space?: number };
const field = control + " min-w-0 min-h-11 max-sm:text-base";
const action = buttonVariants({ className: "min-h-11" });
const link = textLink + " inline-flex min-h-11 items-center";
const steps = (project: Preview["transfer"]["projects"][number]["project"]) =>
  project.ids.map(id => byId.get(id)?.title + (project.done.includes(id) ? " (done)" : " (open)")).join(" → ");

function Restore({ transfer, format, snapshot, space }: Preview) {
  const [choices, choose] = useState<Choices>(new Map());
  const [files, map] = useState(new Map<string, File>());
  const [busy, wait] = useState(false);
  const [message, say] = useState("");
  const [report, save] = useState<ReturnType<typeof restoreReport>>();
  const plan = recoveryPlan(snapshot, transfer, choices);
  const restored = !!report?.restored.length;
  const missing = plan.slots.filter(s => !files.has(s.id)).length;
  const lowSpace = space !== undefined && plan.growth > space;

  async function assign(slot: string, file: File | undefined, csv: boolean) {
    wait(true);
    say("");
    const next = new Map(files);
    next.delete(slot);
    try {
      if (file) {
        if (!file.size) throw new Error();
        if (csv) parseCsv(await readCsv(file));
        next.set(slot, file);
      }
    } catch {
      say(csv ? "Select a readable UTF-8 CSV up to 2 MiB." : "Choose a nonempty release file.");
    } finally { map(next); wait(false); }
  }

  function apply(undo: boolean) {
    try {
      writeLibrary(localStorage, plan, undo);
      save(undo ? undefined : restoreReport(plan, true));
      say(undo ? "Undid the last handoff. Previous projects restored." :
        "Saved the selected projects. Reopen Named projects on this device to refresh your list.");
    } catch (error) {
      if (!undo) save(restoreReport(plan, false));
      say(error instanceof Error && error.message.startsWith("Library changed") ? error.message :
        "Could not update device storage. No changes made.");
    }
  }

  return <div className="space-y-3">
    <p>{format}{!format.startsWith("Version 2") &&
      ". Rebuild file slots from tools. Older formats have no checksum or notes."}</p>
    <p className="whitespace-pre-wrap">Sender notes · {transfer.notes || "None"}</p>
    {!restored && <fieldset disabled={busy} className="min-w-0 space-y-3">
      <legend className="font-semibold">Choose projects to restore</legend>
      {plan.rows.map(r => <div className="space-y-2 border-t pt-3" key={r.incoming.name}>
        <label className="grid min-w-0 gap-1">Restore {r.incoming.name}
          <select className={field} value={r.action} onChange={e => {
            choose(new Map(choices).set(r.incoming.name, e.target.value as "Skip" | "Add" | "Replace" | "Copy"));
            save(undefined); say("");
          }}>
            <option value="Skip">Skip this project</option>
            {r.existing ? <>
              <option value="Copy">Save a separate copy</option>
              <option value="Replace">Replace the saved revision</option>
            </> : <option value="Add">Add project</option>}
          </select>
        </label>
        {r.existing && <p>Saved · {steps(r.existing.project)}</p>}
        <p>Incoming · {steps(r.incoming.project)}</p>
        {r.action === "Copy" && <p>New name · {r.entry.name}</p>}
      </div>)}
      {!!plan.slots.length && <p>Match files in order, baseline first. These checks stay in this tab.
        Select the files again inside each tool. File contents, notes and filter settings are never saved.</p>}
      {plan.slots.map(slot => <label key={slot.id} className="grid min-w-0 gap-1">
        {slot.id} · {slot.project} · {byId.get(slot.tool)?.title}
        <input type="file" className={field} onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          void assign(slot.id, file, slot.tool !== "quality");
        }} />
        <span>{files.get(slot.id)?.name ?? "Awaiting file"}</span>
      </label>)}
      <p role="status">{plan.selected.length} selected · {missing} missing files · estimated extra storage {plan.growth} bytes.
        {" "}{space === undefined ? "Browser estimate unavailable. Saving may fail." : space + " bytes available across this site."}</p>
      {plan.issue && <p role="alert">{plan.issue}</p>}
      {lowSpace && <p role="alert">Insufficient space. Reduce the selection or free browser storage.</p>}
      <button className={action} disabled={!!plan.issue || !plan.selected.length || !!missing || lowSpace}
        onClick={() => apply(false)}>Restore selected projects</button>
    </fieldset>}
    {message && <p role="status">{message}</p>}
    {report && <a className={link} download="restore-report.json"
      href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(report, null, 2))}>
      Download restore report with project names
    </a>}
    {restored && <>
      <h3 className="font-semibold">Check restored projects</h3>
      <button className={action} onClick={() => {
        try {
          say(localStorage.getItem(libraryKey) === plan.after
            ? "Saved projects match the restored step order and completion settings."
            : "The library has changed. Reopen saved projects to check current steps.");
        } catch { say("Could not verify saved projects on this device."); }
      }}>Verify saved steps</button>
      <p>Open each tool in a new tab to verify the step. Completion belongs to your saved project.
        Undo is available until you load another handoff, change the library or leave this page.</p>
      {plan.selected.map(({ entry, incoming }) => <div key={entry.name}>
        <b>{entry.name}</b>
        <ol>{entry.project.ids.map(id => <li key={id}>
          <a href={"/data/" + id} target="_blank" rel="noopener noreferrer" className={link}>{byId.get(id)?.title}</a>
          {" · "}{entry.project.done.includes(id) ? "Complete" : "Open"}
          {plan.slots.filter(s => s.project === incoming.name && s.tool === id).map(s =>
            <p key={s.id}>{s.id} · {files.get(s.id)?.name}</p>)}
        </li>)}</ol>
      </div>)}
      <button className={action} onClick={() => apply(true)}>Undo last handoff</button>
    </>}
  </div>;
}

export default function ImportRecovery() {
  const [revision, increment] = useState(0);
  const [preview, show] = useState<Preview>();
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  async function open(file: File) {
    wait(true); warn(""); show(undefined);
    try {
      if (file.size > 131072) throw new Error("Choose a handoff up to 128 KiB.");
      const data = await previewPackage(await file.text());
      const snapshot = localStorage.getItem(libraryKey);
      recoveryPlan(snapshot, data.transfer, new Map());
      const estimate = await navigator.storage?.estimate?.().catch(() => undefined);
      const space = estimate?.quota !== undefined && estimate.usage !== undefined ?
        Math.max(0, estimate.quota - estimate.usage) : undefined;
      increment(n => n + 1);
      show({ ...data, snapshot, space });
    } catch (e) {
      warn(e instanceof SyntaxError ? "Choose a valid project JSON file." :
        e instanceof Error && !(e instanceof DOMException) ? e.message : "File or device storage unavailable.");
    } finally { wait(false); }
  }
  return <details className={panel + " [overflow-wrap:anywhere]"}>
    <summary className="cursor-pointer py-2 font-semibold">Restore a project handoff</summary>
    <p>Preview a file before changing the library on this device. The active toolkit stays unchanged.</p>
    <label className="grid min-w-0 gap-1">Handoff, library or toolkit file
      <input className={field} disabled={busy} type="file" onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void open(file);
      }} />
    </label>
    {busy && <p role="status">Checking the transfer…</p>}
    {error && <p role="alert">{error}</p>}
    {preview && <Restore key={revision} {...preview} />}
  </details>;
}
