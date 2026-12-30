"use client";

import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { byId, findTools, inputs, kitLink, kitNotes, outputs, readKit, starters, tasks } from "@lib/toolDirectory";
import { control, panel, textLink } from "./PublicDataPage";

const storageKey = "sdv:public-tools:v1";
const action = buttonVariants({ variant: "outline", className: "min-h-11" });

export default function ToolDirectory({ initial }: { initial: string[] | null }) {
  const [kit, setKit] = useState(initial ?? []);
  const [previous, setPrevious] = useState<string[] | null>(null);
  const [status, say] = useState(initial === null ? "Invalid toolkit link. Start a new list or restore a saved one." : "");
  const [query, search] = useState("");
  const [task, chooseTask] = useState("");
  const [input, chooseInput] = useState("");
  const [result, chooseResult] = useState("");
  const visible = findTools(query, task, input, result);

  function update(next: string[], message: string) {
    if (next.join() !== kit.join()) setPrevious(kit);
    setKit(next);
    say(message);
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
        localStorage.setItem(storageKey, kit.join(","));
        say("Toolkit saved on this device.");
      } else if (mode === "Forget") {
        localStorage.removeItem(storageKey);
        say("Saved list removed. Your current list is unchanged.");
      } else {
        const saved = readKit(localStorage.getItem(storageKey) ?? "");
        if (!saved?.length) return say("No valid toolkit saved on this device.");
        update(saved, "Restored the saved toolkit.");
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
        <ol className="divide-y">
          {kit.map((id, i) => {
            const tool = byId.get(id)!;
            return <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
              <a href={"/data/" + id} className={textLink + " py-3"}>{i + 1}. {tool.title}</a>
              <div className="flex flex-wrap text-sm [&>button]:min-h-11 [&>button]:px-2 [&>button]:underline [&>button:disabled]:opacity-50">
                <button disabled={!i} aria-label={"Up · " + tool.title} onClick={() => move(i, -1)}>Up</button>
                <button disabled={i === kit.length - 1} aria-label={"Down · " + tool.title} onClick={() => move(i, 1)}>Down</button>
                <button aria-label={"Remove " + tool.title} onClick={() => update(kit.filter(k => k !== id), tool.title + " removed.")}>Remove</button>
              </div>
            </li>;
          })}
        </ol>
        <div className="flex flex-wrap gap-x-6 text-sm">
          <a className={textLink + " py-3"} href={kitLink(kit)}>Link to this toolkit</a>
          <a className={textLink + " py-3"} download="sdv-tools.md"
            href={"data:text/markdown;charset=utf-8," + encodeURIComponent(kitNotes(kit))}>Download checklist (Markdown)</a>
        </div>
      </>}
      <div className="flex flex-wrap gap-2">
        {!!kit.length && <button className={action} onClick={() => update([], "List cleared.")}>Clear list</button>}
        {previous && <button className={action} onClick={() => {
          if (previous) { setKit(previous); setPrevious(null); say("Last edit undone."); }
        }}>Undo</button>}
        <details className="basis-full text-sm">
          <summary className="cursor-pointer py-3 font-medium">Save or restore on this device</summary>
          <p>Saving replaces the previous toolkit in this browser. Only the ordered tool names are saved or shared.</p>
          <div className="flex flex-wrap gap-2 pt-2">
            {(["Save", "Restore", "Forget"] as const).map(mode => <button key={mode} className={action}
              disabled={mode === "Save" && !kit.length} onClick={() => local(mode)}>{mode}</button>)}
          </div>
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
            value={query} maxLength={100} onChange={e => search(e.target.value)} />
        </label>
        {([{ label: "Task", values: tasks, chosen: task, change: chooseTask },
          { label: "Source", values: inputs, chosen: input, change: chooseInput },
          { label: "Output", values: outputs, chosen: result, change: chooseResult }]).map(f =>
          <label key={f.label} className="grid min-w-0 gap-1">{f.label}
            <select value={f.chosen} onChange={e => f.change(e.target.value)} className={control + " min-h-11 max-sm:text-base"}>
              <option value="">All</option>{f.values.map(v => <option key={v}>{v}</option>)}
            </select>
          </label>)}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <p role="status">{visible.length ? visible.length + (visible.length === 1 ? " tool" : " tools") : "No matches. Try fewer filters."}</p>
        <button className={action} onClick={() => { search(""); chooseTask(""); chooseInput(""); chooseResult(""); }}>Reset filters</button>
      </div>
      <ul className="divide-y border-y">{visible.map(t => {
        const included = kit.includes(t.id);
        return <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="min-w-0 flex-1 basis-60 space-y-1">
            <a className={textLink + " inline-block py-2"} href={"/data/" + t.id}>{t.title}</a>
            <p>{t.use}</p><p className="text-sm text-muted-foreground">{t.input} · {t.results.join(" · ")}</p>
          </div>
          <button className={action} aria-label={(included ? "Added " : "Add ") + t.title} disabled={included}
            onClick={() => update([...kit, t.id], t.title + " added.")}>{included ? "Added" : "Add"}</button>
        </li>;
      })}</ul>
    </section>
  </div>;
}
