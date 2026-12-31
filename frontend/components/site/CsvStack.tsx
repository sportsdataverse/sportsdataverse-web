"use client";

import { useMemo, useState } from "react";
import { stackCoverage, belowCoverage } from "@lib/stackCoverage";
import { csv as auditCsv } from "@lib/workspaceQuery";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { sampleStack, stackCell, stackCsv, stackPlan, type StackOptions } from "@lib/csvStack";
import CsvPair, { csvButton, csvSelect, KeySelect, saveReport, type CsvSheets } from "./CsvPair";
import { panel } from "./PublicDataPage";

const spec = defineTable<{ source: string; output: number | null; match: string; value: string }>().columns(c => [
  c.text("source", { label: "Input row" }), c.int("output", { label: "Planned row" }),
  c.text("match", { label: "First match" }), c.text("value", { label: "Field preview" }),
]).build();

function Coverage({ sheets, report, inspect }: { sheets: CsvSheets; report: ReturnType<typeof stackCsv>; inspect: (i:number)=>void }) {
  const [threshold, choose] = useState(100);
  const rows = useMemo(() => stackCoverage(report.fields,report.records,(r,f)=>stackCell(sheets,r,f)), [sheets,report]);
  const failures = belowCoverage(rows,threshold);
  const missing = rows.reduce((n,r)=>n+r.absent,0);
  const blank = rows.reduce((n,r)=>n+r.blank,0);
  return <details className="space-y-3 [overflow-wrap:anywhere]">
    <summary className="cursor-pointer py-3 font-semibold">Check field coverage after stacking</summary>
    <p>Across {report.kept} planned records · {missing} cells absent from a schema · {blank} blank or whitespace cells.
      Source tracking columns are excluded. All other text counts as filled.</p>
    <label className="grid gap-1">Required fill rate
      <select className={csvSelect} value={threshold} onChange={e => choose(Number(e.target.value))}>
        {[100,95,90,75,50,25].map(n => <option key={n} value={n}>{n}%</option>)}
      </select>
    </label>
    <p role="status">{failures.length} of {rows.length} fields below {threshold}% · Lowest coverage first</p>
    <ol className="max-h-72 divide-y overflow-y-auto" aria-label="Fields below target" tabIndex={0}>
      {failures.map(r => <li key={r.field} className="space-y-1 py-2">
        <strong>{report.fields[r.field-1].name} · {r.filled} of {r.planned} filled</strong>
        <p>Absent {r.absent} · Blank {r.blank} · Filled by left {r.from_left} · Filled by right {r.from_right}
          {" · "}Filled values in omitted repeats {r.filled_omitted}</p>
        <button className={csvButton} onClick={()=>inspect(r.field-1)}>Inspect field {r.field}</button>
      </li>)}
    </ol>
    <button className={csvButton} onClick={()=>saveReport(auditCsv(rows.map(r=>({
      ...r, required_percent:threshold, meets_target:r.filled*100 >= threshold*r.planned,
    }))), "stack-coverage.csv")}>Save coverage CSV</button>
    <p className="text-sm">All data fields by position, without names or values. Inspecting a field resets the preview to masked rows.</p>
  </details>;
}

function Review({ sheets, options }: { sheets: CsvSheets; options: StackOptions }) {
  const [report, setReport] = useState<ReturnType<typeof stackCsv>>();
  const [field, setField] = useState(0);
  const [show, setShow] = useState(false);
  const [repeats, setRepeats] = useState(false);
  const [page, setPage] = useState(0);
  if (!report) return <button className={csvButton} onClick={() => setReport(stackCsv(sheets, options))}>Review stack</button>;
  if (!report.records.length) return <p role="alert">{report.error}</p>;
  const { fields, records, kept, within, across, csv, bytes } = report;
  const filtered = repeats ? records.filter(r => r.first) : records;
  const start = page * 20;
  const rows = filtered.slice(start, start + 20).map(r => {
    const value = stackCell(sheets, r, fields[field]);
    return {
      source: r.file + " " + r.row,
      output: r.output,
      match: r.first ? r.first.file + " " + r.first.row : "Original",
      value: value === null ? "Field absent" : !show ? "Hidden" : JSON.stringify(value.slice(0, 50)) + (value.length > 50 ? "…" : ""),
    };
  });
  return <div className="space-y-3 [&_table]:min-w-[32rem]">
    <h3 className="text-lg font-bold">Source review</h3>
    <div role="status">
      <p>{kept} planned rows · {records.length - kept} omitted</p>
      <p>{within} repeats of a row in the same file · {across} repeats from the other file</p>
      {bytes && <p>{bytes.toLocaleString("en-US")} bytes ready to save</p>}
    </div>
    {report.error && <p role="alert">{report.error}</p>}
    <Coverage sheets={sheets} report={report} inspect={i=>{
      setField(i); setShow(false); setPage(0); setRepeats(false);
    }}/>
    <KeySelect label="Preview field" headers={fields.map(f => f.name)} index={field} onSelect={setField} />
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={repeats} onChange={e => { setRepeats(e.target.checked); setPage(0); }} />
      Show repeated rows only
    </label>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={show} onChange={e => setShow(e.target.checked)} />Show input values (first 50 characters)
    </label>
    <p role="status">{filtered.length ? "Rows " + (start + 1) + "–" + (start + rows.length) + " of " + filtered.length : "No repeats found."}</p>
    <DataTable spec={spec} label="Stacked CSV source positions" rows={rows} empty="No rows match this filter." />
    <p className="text-sm">Data row 1 follows the header. The first match is the earliest copy in file order.
      Omitted repeats have no planned row.</p>
    <div className="flex flex-wrap gap-2">
      <button className={csvButton} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
      <button className={csvButton} disabled={start + rows.length >= filtered.length} onClick={() => setPage(page + 1)}>Next</button>
    </div>
    {csv && <>
      <p className="text-sm">The CSV includes all planned records and their full selected values, even when hidden or filtered here.
        Formula-like text, including signed numbers and already quoted formulas, gets a leading apostrophe.</p>
      <button className={csvButton} onClick={() => saveReport(csv, "stacked-records.csv")}>Save stacked CSV</button>
    </>}
  </div>;
}

const defaults: StackOptions = { schema: "Exact", omit: [], file: true, trace: true, reverse: false, repeats: "Keep all" };

function Report(sheets: CsvSheets) {
  const [options, setOptions] = useState(defaults);
  const { columns, shared, selectable, fields, count, headers, warnings } = stackPlan(sheets, options);
  const leftOnly = sheets.left.headers.length - shared.length;
  const rightOnly = sheets.right.headers.length - shared.length;
  function edit(change: Partial<StackOptions>) {
    setOptions({ ...options, ...change });
  }

  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Align columns</h2>
      <p>Names match exactly after trimming outer spaces. Letter case matters.
        Columns follow the left header, then any new fields from the right.</p>
      <p className="font-semibold">{shared.length} shared · {leftOnly} left only · {rightOnly} right only</p>
      <label className="grid gap-1">Header policy
        <select className={csvSelect} value={options.schema} onChange={e =>
          edit({ schema: e.target.value as StackOptions["schema"], omit: [] })}>
          <option value="Exact">Require matching fields</option>
          <option value="Union">All fields, fill gaps with blanks</option>
          <option value="Shared">Only shared fields</option>
        </select>
      </label>
      <fieldset className="min-w-0 space-y-2">
        <legend className="font-semibold">Data fields · {fields.length} of {selectable.length} selected</legend>
        <p className="text-sm">Changing header policy resets this selection.</p>
        <div className="flex flex-wrap gap-2">
          <button className={csvButton} onClick={() => edit({ omit: [] })}>Select all</button>
          <button className={csvButton} onClick={() => edit({ omit: selectable.map(f => f.name) })}>Select none</button>
        </div>
        <div className="grid max-h-64 overflow-auto p-1 sm:grid-cols-2">
          {columns.map(f => <label key={f.name} className="flex min-h-11 items-center gap-2 [overflow-wrap:anywhere]">
            <input type="checkbox" checked={fields.includes(f)} disabled={!selectable.includes(f)}
              onChange={e => edit({ omit: e.target.checked ? options.omit.filter(name => name !== f.name) : [...options.omit, f.name] })} />
            {f.name} · {f.left < 0 ? "Right only" : f.right < 0 ? "Left only" : "Shared"}
          </label>)}
        </div>
      </fieldset>
    </section>
    <section className={panel}>
      <h2 className="text-xl font-bold">Append records</h2>
      <label className="grid gap-1">Repeated rows
        <select className={csvSelect} value={options.repeats} onChange={e => edit({ repeats: e.target.value as StackOptions["repeats"] })}>
          <option>Keep all</option><option>Keep first</option><option>Require unique</option>
        </select>
      </label>
      <p className="text-sm">A repeat matches all selected values exactly, ignoring source columns.
        Absent fields match empty cells. Removing fields can create new matches.</p>
      <div>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={options.reverse} onChange={e => edit({ reverse: e.target.checked })} />Append right file first
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={options.file} onChange={e => edit({ file: e.target.checked })} />Add source_file (left or right)
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={options.trace} onChange={e => edit({ trace: e.target.checked })} />Add source_row (original position)
        </label>
      </div>
      <div role="status" className="space-y-1">
        <p className="font-semibold">{count} input rows × {headers.length} output columns</p>
        {warnings.map(warning => <p key={warning}>{warning}</p>)}
      </div>
      <p className="text-sm">Review up to 400,000 cells before removing repeats. The final CSV must fit 20,000 rows,
        100 columns, 200,000 cells and 2 MiB.</p>
      {!warnings.length && <Review key={JSON.stringify(options)} sheets={sheets} options={options} />}
    </section>
  </>;
}

export default function CsvStack() {
  return <CsvPair labels={["Left CSV", "Right CSV"]} sample={sampleStack} Report={Report} />;
}
