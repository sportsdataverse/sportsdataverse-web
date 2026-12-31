"use client";

import { useState } from "react";
import { datasets } from "@lib/publicData";
import { type Dataset } from "@lib/catalogView";
import {
  fieldChanges, directoryCsv, directoryPath, directoryResults, emptyDirectory, fieldOptions, schemaOverlap, type Directory,
} from "@lib/fieldDirectory";
import { csv } from "@lib/csvRows";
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

function SeasonChanges({ dataset, season }: { dataset: Dataset; season: string }) {
  const years = dataset.releases.map(r => r.year).sort((a, b) => b - a);
  const pairs = years.flatMap(to => years.filter(from => from < to && (!season || [from,to].includes(Number(season))))
    .map(from => ({ from, to })));
  const [pair, setPair] = useState(0);
  const [losses, setLosses] = useState(false);
  const [keys, setKeys] = useState(false);
  if (!pairs.length) return <p>Two published seasons are needed to compare coverage for this selection.</p>;
  const { from, to } = pairs[pair];
  const rows = fieldChanges(dataset.slug, from, to)
    .filter(r => (!losses || r.movement === "Lower") && (!keys || r.role === "Key component"));
  return <section className={panel + " text-sm [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Field coverage changes</h2>
    <p>Compare all listed fields for {datasetName(dataset)} independently of search. Lowest change first.
      These counts describe populated rows, not the full schema or correctness of a join.</p>
    <label className={label}>Season pair
      <select className={select} value={pair} onChange={e => setPair(Number(e.target.value))}>
        {pairs.map((p, i) => <option value={i} key={i}>{p.from} to {p.to}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap gap-x-6">
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={keys}
        onChange={e => setKeys(e.target.checked)}/>Key components only</label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={losses}
        onChange={e => setLosses(e.target.checked)}/>Lower coverage only</label>
    </div>
    {!rows.length ? <p role="status">No fields match these comparison filters.</p> : <>
      <ul className="divide-y">{rows.map(r => <li key={r.field} className="pt-3">
        <strong>{r.field}</strong> · {r.role} · {r.movement}
        {r.difference_pp !== null && <p>Change {Number(r.difference_pp.toPrecision(4))} percentage points · Missing row change {r.extra_missing}</p>}
        <div className="flex flex-wrap gap-x-4">
          <a className={link} href={r.start_check}>{from} · {r.before ?? "Unknown"} of {r.before_total}</a>
          <a className={link} href={r.end_check}>{to} · {r.after ?? "Unknown"} of {r.after_total}</a>
        </div>
      </li>)}</ul>
      <a className={button} download="field-changes.csv"
        href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv(rows))}>Save coverage changes (CSV)</a>
    </>}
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
        <a className={link} href={"/data/quality/report?" +
          new URLSearchParams({ dataset: r.dataset, season: String(r.season), field })}>Report field</a>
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
    {left && <SeasonChanges key={left.slug + filters.season} dataset={left} season={filters.season}/>}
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
