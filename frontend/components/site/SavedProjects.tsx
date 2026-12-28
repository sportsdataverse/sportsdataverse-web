"use client";

import { SeasonCopy } from './SeasonReview';
import { useState } from "react";
import { Button } from "@components/ui/button";
import type { Saved } from "@lib/projects";
import type { Query } from "@lib/workspaceQuery";

export async function changeProjects(body: unknown) {
  const res = await fetch("/api/account/projects", {
    method:"POST", headers:{"Content-Type":"application/json"}, body: JSON.stringify(body),
  });
  const value = await res.json();
  if (!res.ok) throw new Error(value.message || "Unable to load queries.");
  return value as { items: Saved[]; limit: number };
}

const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";
function Names({item}: {item?: Saved}) {
  return <>
    <label className="grid gap-1 text-sm">Project<input name="project" defaultValue={item?.project ?? "Research"} maxLength={60} required className={field}/></label>
    <label className="grid gap-1 text-sm">Query name<input name="name" defaultValue={item?.name} maxLength={80} required className={field}/></label>
  </>;
}

export function SaveQuery({query, onSave}: {query: Query; onSave: () => void}) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  return <details><summary className="cursor-pointer text-sm font-semibold">Save these filters to a project</summary>
    <form className="my-3 flex flex-wrap items-end gap-3" onSubmit={async e => {
      e.preventDefault();
      const fields = Object.fromEntries(new FormData(e.currentTarget));
      setPending(true);
      try {
        await changeProjects({ ...fields, action:"save", query });
        setMessage("Query saved. Open Saved queries to use it again.");
        onSave();
      } catch (err) { setMessage((err as Error).message); }
      finally { setPending(false); }
    }}>
      <Names/><Button disabled={pending}>Save filters</Button>
    </form><p role="status" className="text-sm">{message}</p>
  </details>;
}

export default function SavedProjects({open,seasonal=false}: {open:(query:Query) => void;seasonal?:boolean}) {
  const [list, setList] = useState<{items:Saved[];limit:number} | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function change(input:unknown) {
    setPending(true); setMessage("");
    try { setList(await changeProjects(input)); }
    catch (err) { setMessage((err as Error).message); }
    finally { setPending(false); }
  }
  return <div className="space-y-3">
    <Button variant="outline" disabled={pending} onClick={() => change({action:"list"})}>{list ? "Refresh saved queries" : "Saved queries"}</Button>
    {list && <p className="text-sm">{list.items.length} of {list.limit} saved. Opening a query restores filters. Run it to retrieve current results.</p>}
    <p role="status" className="text-sm">{message}</p>
    {Array.from(new Set(list?.items.map(i => i.project))).sort().map(project =>
      <section key={project} className="space-y-2"><h3 className="font-semibold">{project}</h3>
        {list?.items.filter(i => i.project === project).map(item =>
          <details key={item.id + item.name} className="rounded-lg border p-3">
            <summary className="cursor-pointer text-sm">{item.name} · {item.query.league}.{item.query.table}</summary>
            <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={e => {
              e.preventDefault();
              change({...Object.fromEntries(new FormData(e.currentTarget)),action:"rename",id:item.id});
            }}>
              <Names item={item}/>
              <Button variant="outline" disabled={pending}>Rename or move</Button>
              <Button type="button" onClick={() => open(item.query)}>Open filters</Button>
              <Button type="button" variant="outline" disabled={pending} onClick={() => {
                if (confirm("Remove this saved query?")) change({action:"delete",id:item.id});
              }}>Remove</Button>
            </form>
            {seasonal && <SeasonCopy key={JSON.stringify(item.query)} query={item.query} open={open}/>}
          </details>)}
      </section>)}
  </div>;
}
