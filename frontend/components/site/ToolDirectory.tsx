"use client";

import { useEffect, useMemo, useState } from "react";
import ToolExport from "./ToolExport";
import { buttonVariants } from "@components/ui/buttonVariants";
import { type Progress, changeSteps, parseProject, projectFile, byId, findTools, inputs, kitLink, kitNotes, outputs, starters, tasks } from "@lib/toolDirectory";
import ProjectShelf from "./ProjectShelf";
import { control, panel, textLink } from "./PublicDataPage";

const storageKey = "sdv:public-tools:v1";
const pageSize = 12;
const action = buttonVariants({ variant: "outline", className: "min-h-11" });

export default function ToolDirectory({ initial }: { initial: string[] | null }) {
  const [project, setProject] = useState<Progress>({ ids: initial ?? [], done: [] });
  const { ids: kit, done } = project;
  const [previous, setPrevious] = useState<Progress | null>(null);
  const [pending, setPending] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const imported = draft && !draftError ? parseProject(draft) : null;
  const nextStep = kit.find(id => !done.includes(id));
  const [status, say] = useState(initial === null ? "Invalid toolkit link. Start a new list or restore a saved one." : "");
  const [query, search] = useState("");
  const [task, chooseTask] = useState("");
  const [input, chooseInput] = useState("");
  const [result, chooseResult] = useState("");
  const [limit, show] = useState(pageSize);
  const visible = useMemo(() => findTools(query, task, input, result), [query, task, input, result]);

  // The search belongs to the history entry, never a shared toolkit URL or export.
  function remember() {
    const directory = { query, task, input, result, limit, scroll: window.scrollY };
    try {
      history.replaceState({ ...history.state, directory }, "");
    } catch {
      // Restricted history should never prevent opening a tool.
    }
  }

  useEffect(() => {
    performance.mark("sdv-tools-ready");
    const saved = history.state?.directory;
    if (!saved || typeof saved.query !== "string" || saved.query.length > 100 ||
        !Number.isSafeInteger(saved.limit) || saved.limit < pageSize || !Number.isFinite(saved.scroll)) return;
    let frame = requestAnimationFrame(() => {
      search(saved.query);
      chooseTask(tasks.includes(saved.task) ? saved.task : "");
      chooseInput(inputs.includes(saved.input) ? saved.input : "");
      chooseResult(outputs.includes(saved.result) ? saved.result : "");
      show(saved.limit);
      frame = requestAnimationFrame(() => window.scrollTo(0, saved.scroll));
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function replace(next: Progress, message: string) {
    if (projectFile(project) !== projectFile(next)) setPrevious(project);
    setProject(next);
    say(message);
  }

  function update(ids: string[], message: string) {
    replace(changeSteps(project, ids), message);
    setPending(false);
  }

  function load(next: Progress) {
    replace(next, "Restored the saved toolkit.");
    setPending(false);
    setDraft("");
    setDraftError("");
  }

  function move(i: number, delta: number) {
    const next = [...kit];
    const [id] = next.splice(i, 1);
    next.splice(i + delta, 0, id);
    update(next, byId.get(id)!.title + " moved to step " + (i + delta + 1) + ".");
  }

  function local(mode: "Save" | "Restore" | "Forget") {
    try {
      if (mode === "Save") {
        localStorage.setItem(storageKey, projectFile(project));
        say("Toolkit saved on this device.");
      } else if (mode === "Forget") {
        localStorage.removeItem(storageKey);
        say("Saved list removed. Your current list is unchanged.");
      } else {
        const saved = parseProject(localStorage.getItem(storageKey) ?? "");
        if (!saved) return say("No valid toolkit saved on this device.");
        load(saved);
      }
    } catch {
      say("Device storage is unavailable. Use the toolkit link or download instead.");
    }
  }

  return <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
    <section id="toolkit" aria-labelledby="kit-heading" className={panel + " scroll-mt-24 lg:col-start-2 lg:row-start-1"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold" id="kit-heading">Your toolkit ({kit.length})</h2>
        <a className={textLink + " py-3 text-sm"} href="#browse">Find tools</a>
      </div>
      <p className="text-sm">Add a starter list or choose individual tools below. Existing steps keep their order.</p>
      <div className="flex flex-wrap gap-2">{starters.map(s =>
        <button key={s.name} className={action} onClick={() => update([...new Set([...kit, ...s.ids])], s.name + " included.")}>{s.name}</button>)}</div>
      {!!kit.length && <>
        <div className="space-y-2 text-sm">
          <p role="status">{done.length} of {kit.length} complete</p>
          <progress value={done.length} max={kit.length} aria-label="Completed steps" className="w-full accent-primary" />
          {nextStep ? <a className={textLink + " block py-3"} href={"/data/" + nextStep}
            target="_blank" rel="noopener">Continue with {byId.get(nextStep)!.title} (new tab)</a> : <p>All steps complete.</p>}
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={pending} onChange={e => setPending(e.target.checked)} /> Only unfinished steps
          </label>
          <button className={action} disabled={!done.length} onClick={() =>
            replace({ ids: kit, done: [] }, "Progress reset.")}>Reset progress</button>
        </div>
        <ol className="divide-y">
          {kit.map((id, i) => {
            const tool = byId.get(id)!;
            const complete = done.includes(id);
            if (pending && complete) return null;
            return <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
              <div className="flex w-full items-center gap-2">
                <label className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center">
                  <input type="checkbox" checked={complete} aria-label={"Complete " + tool.title}
                    onChange={() => replace({ ids: kit, done: complete ? done.filter(d => d !== id) : [...done, id] },
                      tool.title + (complete ? " reopened." : " complete."))} />
                </label>
                <a href={"/data/" + id} className={textLink + " py-3"}>{i + 1}. {tool.title}</a>
              </div>
              <div className="flex flex-wrap text-sm [&>button]:min-h-11 [&>button]:px-2 [&>button]:underline [&>button:disabled]:opacity-50">
                <button disabled={pending || !i} aria-label={"Up · " + tool.title} onClick={() => move(i, -1)}>Up</button>
                <button disabled={pending || i === kit.length - 1} aria-label={"Down · " + tool.title} onClick={() => move(i, 1)}>Down</button>
                <button aria-label={"Remove " + tool.title} onClick={() => update(kit.filter(k => k !== id), tool.title + " removed.")}>Remove</button>
              </div>
            </li>;
          })}
        </ol>
        {pending && <p className="text-sm">Show all steps to reorder them.</p>}
        <p className="text-sm">Open the next step in a new tab or save before leaving. Shared links and Markdown leave out completion marks.</p>
        <div className="flex flex-wrap gap-x-6 text-sm">
          <a className={textLink + " py-3"} href={kitLink(kit)}>Link to this toolkit</a>
          <a className={textLink + " py-3"} download="sdv-tools.md"
            href={"data:text/markdown;charset=utf-8," + encodeURIComponent(kitNotes(kit))}>Download checklist (Markdown)</a>
          <a className={textLink + " py-3"} download="sdv-project.json"
            href={"data:application/json;charset=utf-8," + encodeURIComponent(projectFile(project))}>Download progress (JSON)</a>
        </div>
      </>}
      <div className="flex flex-wrap gap-2">
        {!!kit.length && <button className={action} onClick={() => update([], "List cleared.")}>Clear list</button>}
        {previous && <button className={action} onClick={() => {
          if (previous) { setProject(previous); setPending(false); setPrevious(null); say("Last edit undone."); }
        }}>Undo</button>}
        <details className="basis-full text-sm">
          <summary className="cursor-pointer py-3 font-medium">Save or restore on this device</summary>
          <p>Saving replaces the previous toolkit in this browser. The saved list includes completion marks.</p>
          <div className="flex flex-wrap gap-2 pt-2">
            {(["Save", "Restore", "Forget"] as const).map(mode => <button key={mode} className={action}
              disabled={mode === "Save" && !kit.length} onClick={() => local(mode)}>{mode}</button>)}
          </div>
        </details>
        <ProjectShelf project={project} open={next => { load(next); say(""); }} />
        <details className="min-w-0 basis-full text-sm">
          <summary className="cursor-pointer py-3 font-medium">Restore a project file</summary>
          <p>Review the steps and completion count before replacing the current list. A restore leaves the browser save unchanged.</p>
          <label className="mt-3 grid min-w-0 gap-2">Paste the text of a project JSON file
            <textarea className={control + " max-sm:text-base"} rows={3} value={draft} autoComplete="off" spellCheck={false}
              onChange={e => {
                const raw = e.target.value;
                setDraft(raw.length > 8192 ? "" : raw);
                setDraftError(raw.length > 8192 ? "Choose a project of at most 8,192 characters." : "");
              }} />
          </label>
          {(draftError || (draft && !imported)) && <p role="alert">{draftError || "Check the file version, tool IDs and completed steps."}</p>}
          {imported && <div className="mt-3 space-y-2">
            <p>{imported.done.length} of {imported.ids.length} saved steps complete</p>
            <ol className="list-decimal pl-5">{imported.ids.map(id => <li key={id}>
              {byId.get(id)!.title}{imported.done.includes(id) && " · Complete"}
            </li>)}</ol>
            <button className={action} onClick={() => load(imported)}>Replace current list</button>
          </div>}
          {(draft || draftError) && <button className={action + " mt-2"} onClick={() => {
            setDraft(""); setDraftError("");
          }}>Cancel import</button>}
        </details>
      </div>
      <p role="status" className="text-sm empty:hidden">{status}</p>
    </section>
    <section aria-labelledby="tools-heading" id="browse" className="min-w-0 scroll-mt-24 space-y-4 lg:col-start-1 lg:row-start-1">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="tools-heading" className="text-xl font-bold">Browse tools</h2>
        <a className={textLink + " py-3"} href="#toolkit">Toolkit ({kit.length})</a>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Search
          <input type="search" placeholder="Try NBA or CSV" className={control + " min-h-11 max-sm:text-base"}
            value={query} maxLength={100} onChange={e => { show(pageSize); search(e.target.value); }} />
        </label>
        {([{ label: "Task", values: tasks, chosen: task, change: chooseTask },
          { label: "Source", values: inputs, chosen: input, change: chooseInput },
          { label: "Output", values: outputs, chosen: result, change: chooseResult }]).map(f =>
          <label key={f.label} className="grid min-w-0 gap-1">{f.label}
            <select value={f.chosen} onChange={e => { show(pageSize); f.change(e.target.value); }} className={control + " min-h-11 max-sm:text-base"}>
              <option value="">All</option>{f.values.map(v => <option key={v}>{v}</option>)}
            </select>
          </label>)}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <p role="status">{visible.length ? visible.length + (visible.length === 1 ? " tool" : " tools") : "No matches. Try fewer filters."}</p>
        <button className={action} onClick={() => { show(pageSize); search(""); chooseTask(""); chooseInput(""); chooseResult(""); }}>Reset filters</button>
      </div>
      {visible.length > 0 && <ToolExport key={visible.map(t => t.id).join(",")} tools={visible}/>}
      <ul className="divide-y border-y">{visible.slice(0, limit).map(t => {
        const included = kit.includes(t.id);
        return <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <a className={textLink + " inline-block py-2"} id={"tool-" + t.id} onClick={remember} href={"/data/" + t.id}>{t.title}</a>
            <p>{t.use}</p><p className="text-sm text-muted-foreground">{t.input} · {t.results.join(" · ")}</p>
          </div>
          <button className={action} aria-label={(included ? "Added " : "Add ") + t.title} disabled={included}
            onClick={() => update([...kit, t.id], t.title + " added.")}>{included ? "Added" : "Add"}</button>
        </li>;
      })}</ul>
      {visible.length > limit && <button className={action} onClick={() => {
        const first = visible[limit].id;
        show(limit + pageSize);
        requestAnimationFrame(() => document.getElementById("tool-" + first)?.focus());
      }}>Show more tools ({visible.length - limit} remaining)</button>}
    </section>
  </div>;
}
