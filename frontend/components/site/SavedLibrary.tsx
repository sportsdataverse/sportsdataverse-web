"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import type { Saved } from "@lib/projects";
import type { Query } from "@lib/workspaceQuery";
import { copyRequest, defaultFilters, describeQuery, differences, libraryView, type Filters } from "@lib/savedQueries";
import { SeasonCopy } from "./SeasonReview";

const field = "min-h-11 w-full min-w-0 rounded-md border bg-background px-3 text-base";
const label = "grid min-w-0 gap-1 text-sm";
type Library = { items: Saved[]; limit: number };
type Change = (input: { action: "delete" | "rename" | "save" } & Record<string, unknown>, message: string) => void;

export function Names({ item }: { item?: Saved }) {
  return <>
    <label className={label}>Project<input name="project" defaultValue={item?.project ?? "Research"} maxLength={60} required className={field}/></label>
    <label className={label}>Query name<input name="name" defaultValue={item?.name} maxLength={80} required className={field}/></label>
  </>;
}

function Controls({ items, filters, update, view }: {
  items: Saved[]; filters: Filters; update: (next: Filters) => void; view: ReturnType<typeof libraryView>;
}) {
  const selects = [
    ["project", "Project", view.projects],
    ["league", "League", view.leagues],
    ["table", "Table", view.tables],
    ["sort", "Sort by", ["Project", "Query name", "Dataset"]],
  ] as const;
  return <div className="space-y-2">
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <label className={label + " col-span-full"}>Search saved queries
        <input type="search" autoComplete="off" className={field} value={filters.search} placeholder="Project, query or dataset" maxLength={300}
          onChange={e => update({ ...filters, search: e.target.value })}/>
      </label>
      {selects.map(([key, title, values]) =>
        <label key={key} className={label}>{title}
          <select className={field} value={filters[key]} onChange={e => update({
            ...filters, [key]: e.target.value, ...(key === "league" && { table: "" }),
          })}>
            {key !== "sort" && <option value="">All</option>}
            {values.map(value => <option key={value} value={value}>{key === "league" ? value.toUpperCase() : value}</option>)}
          </select>
        </label>)}
    </div>
    <div className="flex flex-wrap items-center gap-x-4">
      <label className="flex min-h-11 items-center gap-2">
        <input className="size-4" type="checkbox" checked={filters.duplicates} onChange={e => update({ ...filters, duplicates: e.target.checked })}/>
        Duplicates only
      </label>
      <Button variant="ghost" className="min-h-11 underline" onClick={() => update(defaultFilters)}>Reset filters</Button>
      <p role="status" className="text-muted-foreground">{view.results.length
        ? `Showing ${view.results.length} of ${items.length} saved queries.`
        : "No matches. Try another search or reset filters."}</p>
    </div>
  </div>;
}

const titleOf = (s: Saved) => `${s.project} / ${s.name}`;

function Comparison({ selected, clear }: { selected: Saved[]; clear: () => void }) {
  const [a, b] = selected;
  const changes = b ? differences(a.query, b.query) : [];
  return <section className="space-y-2 rounded-md bg-muted p-3">
    <div className="flex flex-wrap items-center justify-between">
      <h3 className="font-semibold">Compare settings · {selected.length} of 2</h3>
      <Button variant="outline" className="min-h-11" onClick={clear}>Clear comparison</Button>
    </div>
    <p>A · {titleOf(a)}</p>
    {b && <p>B · {titleOf(b)}</p>}
    <p role="status">{!b ? "Select another query. Your selection stays as you filter."
      : !changes.length ? "Both queries send the same request."
      : "Only differences are shown. No result rows were loaded."}</p>
    {changes.map(change => <dl className="grid gap-1 border-t pt-2 sm:grid-cols-[7rem_1fr_1fr]" key={change.key}>
      <dt className="font-semibold">{change.key}</dt>
      <dd className="whitespace-pre-wrap">A · {change.left}</dd>
      <dd className="whitespace-pre-wrap">B · {change.right}</dd>
    </dl>)}
  </section>;
}

function Copy({ item, list, change }: { item: Saved; list: Library; change: Change }) {
  const [error, report] = useState("");
  if (list.items.length >= list.limit) return null;
  return <details>
    <summary className="cursor-pointer py-3 font-semibold">Copy to another project</summary>
    <p>Save a separate set of filters. Schedules stay with the original.</p>
    <form className="mt-2 flex flex-wrap items-end gap-3" onChange={() => report("")} onSubmit={e => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      const result = copyRequest(list.items, list.limit, item, String(data.get("project")), String(data.get("name")));
      if (!result.body) return report(result.error);
      change(result.body, "Copy saved. The original is unchanged.");
    }}>
      <label className={label}>Destination project<input className={field} name="project" maxLength={60} required/></label>
      <label className={label}>Copy name<input className={field} name="name" defaultValue={item.name} maxLength={80} required/></label>
      <Button className="min-h-11">Save copy</Button>
    </form>
    {error && <p role="alert" className="pt-2">{error}</p>}
  </details>;
}

export default function SavedLibrary({ list, change, open, seasonal }: {
  list: Library; change: Change; open: (q: Query) => void; seasonal: boolean;
}) {
  const [filters, update] = useState(defaultFilters);
  const [selected, select] = useState<Saved[]>([]);
  const view = libraryView(list.items, filters);
  const free = list.limit - list.items.length;
  return <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
    <p>{list.items.length} of {list.limit} saved. {free > 0
      ? "Opening a query restores filters. Run it to retrieve current results."
      : "Storage full. Remove a saved query to save a new one or make a copy."}</p>
    {list.items.length === 0 ? <p>Browse datasets below, then save filters to start a project.</p> : <>
      <Controls items={list.items} view={view} filters={filters} update={update}/>
      {!!selected.length && <Comparison selected={selected} clear={() => select([])}/>}
      {view.results.map(({ item, others }) => {
        const checked = selected.includes(item);
        const preview = describeQuery(item.query);
        return <section key={item.id} className="rounded-lg border px-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <h3 className="py-2 font-semibold">{item.project}</h3>
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" className="size-4" aria-label={"Compare " + titleOf(item)}
                checked={checked} disabled={!checked && selected.length === 2}
                onChange={() => select(checked ? selected.filter(s => s !== item) : [...selected, item])}/>
              Compare
            </label>
          </div>
          <details>
            <summary className="cursor-pointer py-3">
              {item.name} · {preview.Dataset}
              {others > 0 && <span className="font-semibold"> · {others} other {others === 1 ? "query sends" : "queries send"} the same request</span>}
            </summary>
            <dl className="grid gap-2 rounded-md bg-muted p-3 sm:grid-cols-2">
              {Object.entries(preview).map(([key, value]) => <div key={key}>
                <dt className="text-muted-foreground">{key}</dt>
                <dd className="whitespace-pre-wrap font-mono">{value}</dd>
              </div>)}
            </dl>
            <div className="flex flex-wrap items-end gap-3 py-3">
              <Button className="min-h-11" onClick={() => open(item.query)}>Open filters</Button>
              <Button className="min-h-11" variant="outline" onClick={() => {
                if (confirm("Remove this saved query and any schedules attached to it?"))
                  change({ action: "delete", id: item.id }, "Query removed.");
              }}>Remove</Button>
            </div>
            <form className="flex flex-wrap items-end gap-3 border-t pt-3" onSubmit={e => {
              e.preventDefault();
              change({ ...Object.fromEntries(new FormData(e.currentTarget)), action: "rename", id: item.id }, "Query updated.");
            }}>
              <Names item={item}/>
              <Button className="min-h-11" variant="outline">Rename or move</Button>
            </form>
            <Copy item={item} list={list} change={change}/>
            {seasonal && <SeasonCopy query={item.query} open={open}/>}
          </details>
        </section>;
      })}
    </>}
  </div>;
}
