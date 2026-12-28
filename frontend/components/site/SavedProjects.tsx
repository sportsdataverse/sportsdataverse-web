"use client";

import SavedLibrary, { Names } from "./SavedLibrary";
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
      <Names/><Button className="min-h-11" disabled={pending}>Save filters</Button>
    </form><p role="status" className="text-sm">{message}</p>
  </details>;
}

export default function SavedProjects({open,seasonal=false}: {open:(query:Query) => void;seasonal?:boolean}) {
  const [list, setList] = useState<{items:Saved[];limit:number} | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [revision, advance] = useState(0);
  async function change(input: unknown, success: string) {
    setPending(true);
    setMessage("");
    // Discard selections and edit drafts before a refresh, even if access has expired.
    setList(null);
    try {
      setList(await changeProjects(input));
      advance(n => n + 1);
      setMessage(success);
    } catch (err) {
      setMessage((err as Error).message + " Reload to check your saved queries before trying again.");
    } finally {
      setPending(false);
    }
  }
  return <div className="space-y-3">
    <Button className="min-h-11" variant="outline" disabled={pending} onClick={() => change({ action: "list" }, "")}>
      {pending ? "Updating saved queries…" : list ? "Refresh saved queries" : message ? "Reload saved queries" : "Saved queries"}
    </Button>
    <p role="status" className="text-sm">{message}</p>
    {list && <SavedLibrary key={revision} list={list} open={open} seasonal={seasonal} change={change}/>}
  </div>;
}
