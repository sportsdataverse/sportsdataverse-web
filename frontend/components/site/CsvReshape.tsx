"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { markers } from "@lib/csvProfile";
import { defaultRoles, reshapeCsv, reshapePlan, sampleWide, type ReshapeOptions, type Role } from "@lib/csvReshape";
import CsvSource from "./CsvSource";
import { csvButton, csvSelect, saveReport, type CsvSheet } from "./CsvPair";
import { panel } from "./PublicDataPage";
import { measureCoverage, measureParts } from "@lib/measureParts";

const spec = defineTable<{ row: number; source: number; id: string; metric: string; value: string }>().columns(c => [
  c.int("row", { label: "Output" }), c.int("source", { label: "Source" }),
  c.text("id", { label: "Identifier" }), c.text("metric", { label: "Measure" }),
  c.text("value", { label: "Value" }),
]).build();

const short = (s: string) => JSON.stringify(s.slice(0, 50)) + (s.length > 50 ? "…" : "");

function Preview({ sheet, options }: { sheet: CsvSheet; options: ReshapeOptions }) {
  const [result, setResult] = useState<ReturnType<typeof reshapeCsv>>();
  const [page, setPage] = useState(0);
  const [id, setId] = useState(0);
  const [show, setShow] = useState(false);
  if (!result) return <button className={csvButton} onClick={() => setResult(reshapeCsv(sheet, options))}>Build preview</button>;
  if (!result.records) return <p role="alert">{result.error}</p>;
  const { records, csv, bytes, keep } = result;
  const start = page * 20;
  const rows = records.slice(start, start + 20).map(({ source, column }, i) => ({
    row: start + i + 1, source: source + 1,
    id: !keep.length ? "None" : show ? short(sheet.rows[source][keep[id]]) : "Hidden",
    metric: measureParts(sheet.headers[column], options.dimension).map(short).join(" · "),
    value: show ? short(sheet.rows[source][column]) : "Hidden",
  }));
  return <div className="space-y-3 [&_table]:min-w-[32rem]">
    <h3 className="font-semibold">Long format preview</h3>
    <p role="status">Rows {start + 1}–{start + rows.length} of {records.length} · {bytes.toLocaleString("en-US")} bytes</p>
    {keep.length > 0 && <label className="grid gap-1">Preview identifier
      <select className={csvSelect} value={id} onChange={e => setId(Number(e.target.value))}>
        {keep.map((column, i) => <option key={column} value={i}>{sheet.headers[column]}</option>)}
      </select>
    </label>}
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} />Show input values (first 50 characters)
    </label>
    <DataTable label="Reshaped source records" spec={spec} rows={rows} />
    <div className="flex flex-wrap gap-2">
      <button className={csvButton} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
      <button className={csvButton} disabled={start + rows.length >= records.length} onClick={() => setPage(page + 1)}>Next</button>
    </div>
    <p className="text-sm">Row 1 follows the header. The CSV includes all pages, full measure labels and every kept field,
      even when hidden. Formula-like text, including signed numbers and already quoted formulas, gets a leading apostrophe.</p>
    <button className={csvButton} onClick={() => saveReport(csv, "long-records.csv")}>Save long CSV</button>
  </div>;
}

function Report({ sheet }: { sheet: CsvSheet }) {
  const [roles, setRoles] = useState(() => defaultRoles(sheet));
  const [metric, setMetric] = useState("measure");
  const [value, setValue] = useState("value");
  const [marker, setMarker] = useState("");
  const [drop, setDrop] = useState(false);
  const [trace, setTrace] = useState(true);
  const [byField, setByField] = useState(false);
  const [alphabetical, setAlphabetical] = useState(false);
  const [delimiter, separate] = useState("");
  const [prefix, setPrefix] = useState(false);
  const [name, rename] = useState("season");
  const [original, retain] = useState(false);
  const options = useMemo(() => ({ roles, metric, value, marker, drop, trace, byField, alphabetical,
    dimension: delimiter ? { delimiter, prefix, name, original } : undefined }),
    [roles, metric, value, marker, drop, trace, byField, alphabetical, delimiter, prefix, name, original]);
  const { fields, names, rows, gaps, warnings } = useMemo(() => reshapePlan(sheet, options), [sheet, options]);
  const grid = delimiter && fields.length && fields.every(f => f.labels.length) ?
    measureCoverage(fields.map(f => f.labels)) : null;
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Assign columns</h2>
      <p>Keep identifiers on every row. Each measure becomes a row with its labels and value.
        Omit columns you don’t need.</p>
      <div className="flex flex-wrap gap-2">
        <button className={csvButton} onClick={() => setRoles(defaultRoles(sheet))}>Reset roles</button>
        <button className={csvButton} onClick={() => setRoles(roles.map(() => "Keep"))}>Keep all</button>
        <button className={csvButton} onClick={() => setRoles(roles.map(() => "Omit"))}>Omit all</button>
      </div>
      <div className="grid max-h-80 gap-2 overflow-auto p-1 sm:grid-cols-2">
        {sheet.headers.map((name, i) => <label key={i} className="grid min-w-0 gap-1 [overflow-wrap:anywhere]">
          {name}
          <select className={csvSelect} value={roles[i]} onChange={e =>
            setRoles(roles.map((role, j) => i === j ? e.target.value as Role : role))}>
            <option>Keep</option><option>Measure</option><option>Omit</option>
          </select>
        </label>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">Measure column name
          <input className={csvSelect} maxLength={120} value={metric} onChange={e => setMetric(e.target.value)} />
        </label>
        <label className="grid gap-1">Value column name
          <input className={csvSelect} maxLength={120} value={value} onChange={e => setValue(e.target.value)} />
        </label>
        <label className="grid gap-1">Missing values
          <select className={csvSelect} value={marker} onChange={e => setMarker(e.target.value)}>
            {markers.map(s => <option key={s} value={s}>{s ? "Blanks and exact " + s : "Blanks only"}</option>)}
          </select>
        </label>
        <label className="grid gap-1">Row order
          <select className={csvSelect} value={Number(byField)} onChange={e => setByField(e.target.value === "1")}>
            <option value="0">By source row</option><option value="1">By measure</option>
          </select>
        </label>
      </div>
      <div>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={drop} onChange={e => setDrop(e.target.checked)} />Skip missing measures
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={alphabetical} onChange={e => setAlphabetical(e.target.checked)} />Sort measure names alphabetically
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={trace} onChange={e => setTrace(e.target.checked)} />Include source row numbers
        </label>
      </div>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">Split measure names</h2>
      <p>Turn points_2025 into points and 2025 using the last underscore.</p>
      <label className="grid gap-1">Measure separator
        <select className={csvSelect} value={delimiter} onChange={e => separate(e.target.value)}>
          <option value="">Keep whole names</option><option value="_">Underscore</option>
          <option value="-">Hyphen</option><option value=".">Period</option><option value=" ">Space</option>
        </select>
      </label>
      {delimiter && <>
        <label className="grid gap-1">Extra column name
          <input className={csvSelect} value={name} maxLength={120} onChange={e => rename(e.target.value)}/>
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={prefix} onChange={e => setPrefix(e.target.checked)}/>Take the extra label before the first separator instead
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={original} onChange={e => retain(e.target.checked)}/>Keep original names in source_measure
        </label>
        {grid && <div className="[overflow-wrap:anywhere]">
          <p>{grid.metrics.length} distinct measures · {grid.levels.length} distinct labels · {grid.missing.length} absent combinations</p>
          <details>
            <summary className="py-3 cursor-pointer">Review column mapping and gaps</summary>
            <ul>{fields.map(f => <li key={f.index}>{sheet.headers[f.index]} → {f.labels.slice(0,2).join(" · ")}</li>)}</ul>
            <p>Absent combinations among selected headers, first 20</p>
            <ul>{grid.missing.slice(0,20).map((m,i) => <li key={i}>{m.metric} · {m.level}</li>)}</ul>
          </details>
        </div>}
      </>}
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">Check the output</h2>
      <div role="status" className="space-y-1">
        <p>{sheet.rows.length} source rows × {fields.length} measures · {gaps} missing {drop ? "skipped" : "kept"}</p>
        <p className="font-semibold">{rows} output rows × {names.length} columns</p>
        {warnings.map(message => <p key={message}>{message}</p>)}
      </div>
      <details className="[overflow-wrap:anywhere]">
        <summary className="min-h-11 cursor-pointer py-2 font-medium">Output headers and missing counts</summary>
        <ol className="list-decimal pl-6">{names.map((name, i) => <li key={i}>{name || "(blank)"}</li>)}</ol>
        <ul className="mt-2 list-disc pl-6">{fields.map(f => <li key={f.index}>{sheet.headers[f.index]} · {f.blanks} missing</li>)}</ul>
      </details>
      <p className="text-sm">Output must fit 20,000 rows, 100 columns, 200,000 cells and 2 MiB. Oversized exports stop before download.</p>
      {!warnings.length && <Preview key={JSON.stringify(options)} sheet={sheet} options={options} />}
    </section>
  </>;
}

export default function CsvReshape() {
  return <CsvSource example={sampleWide} prompt="Practice scores ready. Set team to Keep to repeat the name with each season." report={Report} />;
}
