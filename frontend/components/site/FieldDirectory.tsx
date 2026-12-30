"use client";

import { useState } from "react";
import { datasets } from "@lib/publicData";
import { type Dataset } from "@lib/catalogView";
import {
  directoryCsv, directoryPath, directoryResults, emptyDirectory, fieldOptions, schemaOverlap, type Directory,
} from "@lib/fieldDirectory";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";

const select = control + " min-h-11 min-w-0 max-sm:text-base";
const label = "grid min-w-0 gap-1 text-sm font-medium";
const button = buttonVariants({ variant: "outline", className: "min-h-11" });
const link = textLink + " inline-flex min-h-11 items-center text-sm";
const datasetName = (d: Dataset) => d.league + " · " + d.title;
const names = (items: readonly (number | string)[]) => items.join(", ") || "None";

function CompareFields({ left, right, season }: { left: Dataset; right: Dataset; season: string }) {
  const overlap = schemaOverlap(left, right, season);
  return <section className={panel + " text-sm [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Compare datasets</h2>
    <p>All catalog fields, independent of search and field filters.
      Common seasons{season && " in selection"} · {names(overlap.years)}</p>
    <p><strong>Exact names in both</strong> · {names(overlap.shared)}</p>
    <div className="grid gap-4 sm:grid-cols-2">
      {[left, right].map((d, i) => <div key={d.slug} className="space-y-1 border-t pt-3">
        <h3 className="font-semibold">{datasetName(d)}</h3>
        <p>{d.grain}</p>
        <p>Key components · {names(d.keys)}</p>
        <p>Only here · {names(i ? overlap.rightOnly : overlap.leftOnly)}</p>
      </div>)}
    </div>
    <p className="border-l-2 border-primary pl-3"><strong>Before joining</strong> · {overlap.risk} Check for missing or
      repeated identifiers on both sides. Compare row counts before and after the join.</p>
  </section>;
}

type Matches = ReturnType<typeof directoryResults>;

function Field({ rows, focused }: { rows: Matches; focused: boolean }) {
  const { field, type, definition } = rows[0];
  const [open, setOpen] = useState(focused);
  return <details className="border-t text-sm [overflow-wrap:anywhere]" open={open}
    onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer py-4">
      <strong>{field}</strong> · {type} · {rows.length} {rows.length === 1 ? "release" : "releases"}
    </summary>
    <p>{definition}</p>
    {open && rows.map(r => <section key={r.source} className="mt-3 space-y-1 rounded-md border px-3 pt-3">
      <h3 className="font-semibold">{r.league} · {r.title} · {r.season}</h3>
      <p>{r.grain} · {r.role}</p>
      <p>Example · <code>{r.example ?? "Unavailable"}</code></p>
      <p className="tabular-nums">{r.status} {r.percent} · {r.populated === null ? "No verified count" :
        `${r.populated.toLocaleString("en-US")} of ${r.total?.toLocaleString("en-US")} populated · ${r.missing} missing`}</p>
      <div className="flex flex-wrap gap-x-4">
        <a className={link} href={r.coverage}>Check coverage</a>
        <a className={link} href={r.catalog}>See sample</a>
        <a className={link} href={r.verify}>Verify file</a>
      </div>
    </section>)}
  </details>;
}

const labels = {
  dataset: "Dataset", season: "Season", field: "Exact field", type: "Field type",
  role: "Field role", status: "Coverage", compare: "Compare dataset with",
};

export default function FieldDirectory({ initial }: { initial: Directory }) {
  const [filters, setFilters] = useState(initial);
  const [term, search] = useState("");
  const left = datasets.find(d => d.slug === filters.dataset);
  const right = datasets.find(d => d.slug === filters.compare);
  const results = directoryResults(filters, term);
  const fields = [...new Set(results.map(r => r.field))].sort();
  const releases = new Set(results.map(r => r.source)).size;

  function picker(key: keyof Directory) {
    const isDataset = key === "dataset" || key === "compare";
    return <label className={label}>{labels[key]}
      <select className={select} value={filters[key]} onChange={e => {
        const value = e.target.value;
        const next = { ...filters, [key]: value };
        if (!next.dataset || next.dataset === next.compare) next.compare = "";
        setFilters(next);
      }}>
        <option value="">{key === "compare" ? "No comparison" : "All"}</option>
        {fieldOptions[key].filter(v => key !== "compare" || v !== filters.dataset).map(v =>
          <option key={v} value={v}>{isDataset ? datasetName(datasets.find(d => d.slug === v)!) : v}</option>)}
      </select>
    </label>;
  }

  function download() {
    const url = URL.createObjectURL(new Blob([directoryCsv(results)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "sdv-field-dictionary.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Find a field</h2>
      <div className="grid gap-3 md:grid-cols-2">
        <label className={label}>Search names and definitions
          <input type="search" className={select} maxLength={100} value={term}
            onChange={e => search(e.target.value)} placeholder="e.g. home score"/>
        </label>
        {picker("field")}
        {picker("dataset")}
        {picker("season")}
        {left && picker("compare")}
      </div>
      <details open={!!(initial.type || initial.role || initial.status)}>
        <summary className="cursor-pointer py-3 text-sm font-medium">Type, role and coverage
          {[filters.type, filters.role, filters.status].filter(Boolean).map(value => " · " + value)}</summary>
        <div className="grid gap-3 sm:grid-cols-3">{picker("type")}{picker("role")}{picker("status")}</div>
      </details>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button className={button} onClick={() => { search(""); setFilters(emptyDirectory); }}>Clear filters</button>
        {term.trim() ? <span className="text-sm">Search stays local. Clear the text to share filters.</span> :
          <a className={link} href={directoryPath(filters)}>Link to this view</a>}
        {!!results.length && <button className={button} onClick={download}>Save field matches (CSV)</button>}
      </div>
      <p className="text-sm">Choose a dataset to compare field names and keys. Search results and CSV
        cover the first dataset when comparing.</p>
    </section>
    {left && right && <CompareFields left={left} right={right} season={filters.season}/>}
    <section className={panel}>
      <h2 className="text-xl font-bold">Matching fields</h2>
      <p role="status">{fields.length} {fields.length === 1 ? "field" : "fields"} across {releases} {releases === 1 ? "release" : "releases"}</p>
      {fields.length ? <div>{fields.map(field => <Field key={field + (fields.length === 1 ? "-focus" : "")}
        rows={results.filter(r => r.field === field)} focused={fields.length === 1}/>)}</div>
        : <p>Try another selection. Some datasets have no published file for the selected year.</p>}
    </section>
  </>;
}
