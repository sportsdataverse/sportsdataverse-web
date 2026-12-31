"use client";

import { useState } from "react";
import { contractLink, editions, inspectRead, reads, selectContract } from "@lib/publicContract";
import { control, panel, textLink } from "./PublicDataPage";

const input = control + " min-h-11 min-w-0 max-sm:text-base";
const link = textLink + " inline-flex min-h-11 items-center";
const datasets = Array.from(new Set(reads.map(item => item.dataset)));

type Selection = ReturnType<typeof selectContract>;

export default function ContractBrowser({ initial }: { initial: Selection }) {
  return <section className={panel + " scroll-mt-24 [overflow-wrap:anywhere]"} id="contract" aria-labelledby="contract-title">
    <h2 id="contract-title" className="text-xl font-bold">Read the API contract</h2>
    <p>Compare six GET examples from two public OpenAPI snapshots. This reference makes no API requests.</p>
    {initial ? <Browser initial={initial} /> :
      <p role="alert">Unknown snapshot or operation. <a className={link} href="/data/guide#contract">Reset contract</a></p>}
  </section>;
}

function Browser({ initial }: { initial: NonNullable<Selection> }) {
  const [edition, setEdition] = useState(initial.snapshot.revision);
  const [read, setRead] = useState(initial.read);
  const [probe, setProbe] = useState("");
  const [season, setSeason] = useState("2025");
  const [format, setFormat] = useState("parquet");
  const { known, parameters, example, issue } = inspectRead(read, edition, season, format, probe);
  return <>
    <div className="grid gap-4 text-sm md:grid-cols-2">
      <label className="grid min-w-0 gap-1">Contract operation
        <select className={input} value={read.id}
          onChange={e => setRead(reads.find(r => r.id === e.target.value)!)}>
          {datasets.map(name => <optgroup key={name} label={name}>
            {reads.filter(r => r.dataset === name).map(r => <option key={r.id} value={r.id}>{r.title}</option>)}
          </optgroup>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Contract edition
        <select className={input} value={edition}
          onChange={e => setEdition(editions.find(item => item.revision === e.target.value)!.revision)}>
          {editions.map(e => <option key={e.revision} value={e.revision}>{e.date} · {e.revision}</option>)}
        </select>
      </label>
    </div>
    <div aria-live="polite" className="space-y-1">
      <h3 className="font-bold">{read.dataset} · {read.title}</h3>
      <p className="text-sm">{read.added ? <>
        <code>{read.added.join(", ")}</code> {edition === editions[0].revision ? "added since 15 December." : "absent here, added by 30 December."}
      </> : <>The named query parameters match in both editions. Compare WNBA play rows to see a change.</>}</p>
    </div>
    {read.id === "wnba-frozen" && <p className="border-l-2 border-primary pl-3 text-sm">
      Deprecated and frozen in October 2026. No removal date announced. Switch to{" "}
      <a className={link} href={contractLink(edition, "wnba-base")}>base totals</a> or{" "}
      <a className={link} href={contractLink(edition, "wnba-advanced")}>advanced totals</a>.
    </p>}
    <div className="grid gap-3 text-sm md:grid-cols-2">
      <label className="grid min-w-0 gap-1">Example season ({read.required ? "required" : "optional"})
        <input className={input} inputMode="numeric" maxLength={4} value={season} required={!!read.required}
          onChange={e => setSeason(e.target.value)} />
      </label>
      {read.formats && <label className="grid min-w-0 gap-1">Download format
        <select className={input} value={format} onChange={e => setFormat(e.target.value)}>
          {read.formats.map(f => <option key={f}>{f}</option>)}
        </select>
      </label>}
    </div>
    <div role="status" className="rounded-md bg-muted p-3 text-sm">
      {issue || <code>GET {example}</code>}
    </div>
    {read.formats && <p className="text-sm">The path fixes the schema and table. Downloads require bulk export permission.</p>}
    <div className="space-y-2 text-sm">
      <label className="grid gap-1">Check a parameter name
        <input className={input} value={probe} maxLength={60} placeholder="season" autoComplete="off"
          onChange={e => setProbe(e.target.value)} />
      </label>
      <p role="status">{!probe.trim() ? "Checks only explicit OpenAPI names. Column filter suffixes are separate." :
        known ? "Listed for this operation." : "Absent from this operation’s named parameters in this edition."}</p>
      <p className="font-mono">{parameters.join(", ")}</p>
    </div>
    {read.id === "mbb-schedule" && <div className="space-y-2 border-l-2 border-primary pl-3 text-sm">
      <h3 className="font-bold">Column filter examples</h3>
      <p>Pass two seasons in one comma list, <code>season__in=2024,2025</code>. Use one key for the whole list.</p>
      <p><code>game_date__gte=2025-02-01&amp;game_date__lt=2025-03-01</code> includes February 1 through February 28 and excludes March 1.</p>
    </div>}
    <details className="text-sm" key={read.id}>
      <summary className="cursor-pointer py-3 font-medium">Response shape</summary>
      {read.formats ? <p>A streamed {format === "csv" ? "CSV" : "Parquet"} file for one season.</p> : <>
        <p>JSON object · count (integer), data (array) and optional next (string or null).</p>
        <details className="ml-4">
          <summary className="cursor-pointer py-3">data[] · selected nullable fields</summary>
          <ul>{read.fields.map(field => <li className="font-mono" key={field}>{field}</li>)}</ul>
        </details>
      </>}
    </details>
    <div className="flex flex-wrap gap-x-5 border-t text-sm">
      <a className={link} href={contractLink(edition, read.id)}>Link to this edition and operation</a>
      <a className={link} href="/data/tutorial#builder">Build a tutorial request</a>
    </div>
  </>;
}
