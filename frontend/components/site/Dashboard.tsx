"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { blank, follow, identity, matches, templates, type Board, type Entity, type Panel } from "@lib/board";
import { leagueNames, queryString, type Row } from "@lib/workspaceQuery";
import type { Saved } from "@lib/projects";
import { changeProjects } from "./SavedProjects";
import ResultTable from "./ResultTable";
import WatchDigest from "./WatchDigest";
import ChartStudio from "./ChartStudio";

const field = "min-w-0 rounded-md border bg-background px-3 py-2 text-sm";
type Run = (request: object) => Promise<{data: Row[]; modified?: string}>;
function Tile({panel,items,run,change,move,remove,first,last}: {
  panel:Panel; items?:Entity[]; run:Run; change:(note:string)=>void;
  move:(offset:number)=>void; remove:()=>void; first:boolean; last:boolean;
}) {
  const [result, set] = useState<Awaited<ReturnType<Run>>>();
  const [busy, wait] = useState(false);
  const [status, report] = useState("");
  const rows = matches(result?.data ?? [],panel.query.league,items,panel.query.table);
  return <article className="min-w-0 space-y-4 rounded-xl border bg-card p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="break-all text-xl font-semibold">{panel.name}</h2>
      <div className="flex gap-2 text-sm underline">
        <button disabled={first} className="disabled:opacity-40" onClick={()=>move(-1)}>Earlier</button>
        <button disabled={last} className="disabled:opacity-40" onClick={()=>move(1)}>Later</button>
        <button onClick={remove}>Unpin</button>
      </div>
    </div>
    <code className="block break-all text-xs">{decodeURIComponent(queryString(panel.query))}</code>
    <textarea aria-label={"Notes for "+panel.name} placeholder="Private notes" maxLength={1200} className={field+" w-full"}
      value={panel.note} onChange={e=>change(e.target.value)}/>
    <div className="flex flex-wrap items-center gap-3">
      <Button disabled={busy} onClick={async()=>{
        wait(true); report(""); set(undefined);
        try { set(await run({action:"refresh",query:panel.query})); }
        catch(err) {report((err as Error).message);}
        finally { wait(false); }
      }}>{busy?"Refreshing…":"Refresh · 1 call"}</Button>
      {result && <span className="text-xs">Source date · {result.modified || "Unavailable"}</span>}
    </div>
    <p role="status">{status}</p>
    {result && (rows.length ? <>
      <ResultTable rows={rows}/>
      <details><summary className="cursor-pointer">Chart these rows</summary>
        <ChartStudio key={JSON.stringify(items)} query={panel.query} rows={rows} paid={!items} list={Boolean(items)}/>
      </details>
    </> : <p>{items ? "None of the returned rows matched this list by ID." : "No returned rows."}</p>)}
  </article>;
}

export default function Dashboard({storage}: {storage:string}) {
  const [board, update] = useState<Board>();
  const [saved, library] = useState<Saved[]>([]);
  const [active, select] = useState("");
  const [message, report] = useState("");
  const [saving, wait] = useState(false);
  const [dirty, mark] = useState(false);
  const [original, remember] = useState<string|null>(null);
  const list = board?.lists.find(l=>l.id===active);
  function edit(value:Board) {update(value);mark(true);report("");}
  async function send(request: object) {
    const r=await fetch("/api/account/board",{method:"POST",headers:{"Content-Type":"application/json","X-Board":storage},
      body:JSON.stringify(request),cache:"no-store"});
    const data=await r.json();
    if (!r.ok) throw Error(data.message || "Dashboard unavailable.");
    return data;
  }
  async function open() {
    wait(true);
    try {
      const token=localStorage.getItem(storage);
      update(await send({action:"open",token}));
      remember(token);
      report("");
    } catch(err){report((err as Error).message);}
    finally {wait(false);}
  }
  async function save() {
    wait(true);
    try {
      const {token}=await send({action:"save",board});
      if (localStorage.getItem(storage)!==original) throw Error("Another tab changed the dashboard. Copy your notes and reload.");
      localStorage.setItem(storage,token);
      remember(token);mark(false);report("Saved in this browser.");
    } catch(err){report((err as Error).message);}
    finally {wait(false);}
  }
  function clear() {
    if(!confirm("Remove this dashboard, its notes and lists from this browser? Saved projects will remain.")) return;
    try { localStorage.removeItem(storage); } catch { return report("Allow site storage to clear this dashboard."); }
    update(blank); remember(null);select("");mark(false);report("Dashboard removed.");
  }
  function pin({name,query}:Pick<Panel,"name"|"query">) {
    if (board) edit({...board,panels:[...board.panels,{name,query,note:"",id:crypto.randomUUID()}]});
  }
  return <>
    <p className="text-sm text-muted-foreground">This browser stores your encrypted notes, filters and watchlists for up to a year from each save. Results stay in memory. Clearing site data or rotating the site key removes access.</p>
    <div className="flex flex-wrap items-center gap-3">
      {board ? <Button disabled={saving||!dirty} onClick={save}>{dirty?"Save changes":"Saved"}</Button> :
        <Button disabled={saving} onClick={open}>Open dashboard</Button>}
      <button disabled={saving} className="text-sm underline" onClick={clear}>Clear local dashboard</button>
      <p role="status" className="text-sm">{message}</p>
    </div>
    {board && <fieldset disabled={saving} className="min-w-0 space-y-5">
      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="text-lg font-semibold">Pin a starting query · {board.panels.length}/12</h2>
        <div className="flex flex-wrap gap-2">
          {[...templates,...saved].map((item,i)=><Button key={i} variant="outline" disabled={board.panels.length>=12}
            className="h-auto whitespace-normal break-all" onClick={()=>pin(item)}>+ {"project" in item ? item.project+" / " : ""}{item.name}</Button>)}
          <Button variant="ghost" onClick={async()=>{
            try {const items=(await changeProjects({action:"list"})).items;library(items);report(items.length?"Pick a saved query to pin.":"No saved queries yet.");}
            catch(err){report((err as Error).message);}
          }}>Load saved queries</Button>
        </div>
        <p className="text-sm text-muted-foreground">Pinning copies the current filters. Refresh checks access and coverage for each dataset.</p>
      </section>
      <section className="space-y-3 rounded-xl border p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">Watchlists</h2>
          <select className={field} aria-label="Filter by list" value={active} onChange={e=>select(e.target.value)}>
            <option value="">All returned rows</option>
            {board.lists.map(l=><option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <form className="flex min-w-0 flex-wrap gap-2" onSubmit={e=>{
            e.preventDefault();const name=String(new FormData(e.currentTarget).get("list")).trim();
            if(!name||board.lists.some(l=>l.name.toLowerCase()===name.toLowerCase())) return report("Choose a unique list name.");
            const id=crypto.randomUUID();edit({...board,lists:[...board.lists,{id,name,items:[]}]}); select(id);e.currentTarget.reset();
          }}>
            <input name="list" required maxLength={80} aria-label="New list name" className={field} placeholder="New list name"/>
            <Button disabled={board.lists.length>=10} variant="outline">Create list</Button>
          </form>
        </div>
        <p className="text-sm">Lists match ESPN athlete and team IDs in supported box scores, schedules, rosters and season totals. Other sources stay hidden while filtering. Following never enables notifications.</p>
        {list && <>
          <form key={list.id} className="flex flex-wrap gap-2" onSubmit={e=>{
            e.preventDefault();const entry=Object.fromEntries(new FormData(e.currentTarget)) as Entity;
            try {
              const items=follow(list.items,entry);
              if(items.length>50)return report("Each list holds up to 50 entries.");
              edit({...board,lists:board.lists.map(l=>l===list?{...l,items}:l)});e.currentTarget.reset();
            }catch{ report("Enter a display name and a numeric ESPN ID."); }
          }}>
            <select name="league" aria-label="League" className={field}>{leagueNames.map(l=><option value={l} key={l}>{l.toUpperCase()}</option>)}</select>
            <select name="kind" className={field} aria-label="Entity type"><option value="player">Player</option><option value="team">Team</option></select>
            <input className={field} name="id" aria-label="ESPN ID" placeholder="ESPN ID" required pattern="[0-9]{1,20}"/>
            <input className={field} name="label" aria-label="Display name" placeholder="Display name" required maxLength={80}/>
            <Button>Add to list</Button>
          </form>
          <ul className="flex flex-wrap gap-2">{list.items.map(item=><li key={identity(item)} className="break-all rounded-md border p-2 text-sm">
            {item.label} · {identity(item)} <button className="underline" onClick={()=>edit({...board,lists:board.lists.map(l=>l===list?
            {...l,items:l.items.filter(t=>t!==item)}:l)})}>Remove</button></li>)}</ul>
          <WatchDigest key={JSON.stringify(list)} list={list} send={send}
            change={rules=>edit({...board,lists:board.lists.map(l=>l===list?{...l,rules}:l)})}/>
          <button className="text-sm underline" onClick={()=>{edit({...board,lists:board.lists.filter(l=>l!==list)});select("");}}>Delete list</button>
        </>}
      </section>
      <label className="flex items-center gap-3 text-sm">Layout
        <select className={field} value={board.layout} onChange={e=>edit({...board,layout:e.target.value as Board["layout"]})}>
          <option value="columns">Two columns</option><option value="stack">Full width</option>
        </select>
      </label>
      <div className={"grid grid-cols-1 gap-4 "+(board.layout==="columns"?"lg:grid-cols-2":"")}>
        {board.panels.map((p,i)=><Tile key={p.id} panel={p} items={list?.items} run={send} first={!i} last={i===board.panels.length-1}
          remove={()=>edit({...board,panels:board.panels.filter(t=>t!==p)})}
          change={note=>edit({...board,panels:board.panels.map(t=>t===p?{...p,note}:t)})}
          move={offset=>{const panels=[...board.panels];panels.splice(i,1);panels.splice(i+offset,0,p);edit({...board,panels});}}/>)}
      </div>
    </fieldset>}
  </>;
}
