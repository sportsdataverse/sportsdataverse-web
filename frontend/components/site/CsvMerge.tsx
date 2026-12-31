"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { csvLimits } from "@lib/csvProfile";
import { csv as generateCsv } from "@lib/workspaceQuery";
import { mergeUsage, usageKinds, mergeCsv, mergeLimits, outputCell, type MergeOptions } from "@lib/csvMerge";
import { contracts, operations, sampleJoin, type Contract, type Operation, type Plan } from "@lib/joinPlan";
import CsvPair, { csvButton, csvSelect, saveReport, type CsvSheets } from "./CsvPair";
import JoinKeys from "./JoinKeys";
import { panel } from "./PublicDataPage";

type Result = ReturnType<typeof mergeCsv>;
const spec = defineTable<{ output: number; left: number | null; right: number | null; value: string }>().columns(c => [
  c.int("output", { label: "Output" }), c.text("value", { label: "Field preview" }),
  c.int("left", { label: "Left row" }), c.int("right", { label: "Right row" }),
]).build();

function Fields({ name, headers, selected, change }: {
  name: string; headers: string[]; selected: number[]; change: (selection: number[]) => void;
}) {
  return <fieldset className="min-w-0 space-y-2">
    <legend className="font-semibold">{name} · {selected.length} of {headers.length}</legend>
    <div className="flex flex-wrap gap-2">
      <button className={csvButton} onClick={() => change(headers.map((_, i) => i))}>Select all</button>
      <button className={csvButton} onClick={() => change([])}>Select none</button>
    </div>
    <div className="max-h-60 overflow-auto">
      {headers.map((header, i) => <label key={i} className="flex min-h-11 items-center gap-2 px-1 [overflow-wrap:anywhere]">
        <input type="checkbox" checked={selected.includes(i)} onChange={e =>
          change(e.target.checked ? [...selected, i].sort((a, b) => a - b) : selected.filter(x => x !== i))} />
        {header}
      </label>)}
    </div>
  </fieldset>;
}

function Usage({ sheets, sources }: { sheets: CsvSheets; sources: NonNullable<Result["sources"]> }) {
  const [side, setSide] = useState<"left"|"right">("left");
  const [kind, setKind] = useState("All");
  const [largest, setLargest] = useState(false);
  const [page, setPage] = useState(0);
  const { rows, used, missing, extra } = useMemo(() => mergeUsage(sources, side, sheets[side].rows.length), [sheets, sources, side]);
  const items = rows.filter(r => kind === "All" || r.kind === kind);
  if (largest) items.sort((a,b) => b.uses - a.uses);
  const start = page * 10;
  return <section className="space-y-3 border-t pt-4" aria-label="Source audit">
    <h3 className="text-lg font-bold">Where did each input row go?</h3>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid gap-1">Trace input<select className={csvSelect} value={side}
        onChange={e => {setSide(e.target.value === "left" ? "left" : "right"); setPage(0)}}>
        <option value="left">Left CSV</option><option value="right">Right CSV</option>
      </select></label>
      <label className="grid gap-1">Source status<select className={csvSelect} value={kind}
        onChange={e => {setKind(e.target.value); setPage(0)}}>
        <option>All</option>{usageKinds.map(k => <option key={k} value={k}>{k} ({rows.filter(r => r.kind === k).length})</option>)}
      </select></label>
    </div>
    <p>Of {rows.length} input rows, {used} appear in the output. Reuse adds {extra} rows. Another {missing} output rows lack a record on this side.</p>
    <p>Unmatched rows were kept without a partner. Excluded rows never appear in the output.</p>
    <label className="flex min-h-11 gap-2 items-center"><input type="checkbox" checked={largest}
      onChange={e=>{setLargest(e.target.checked); setPage(0)}}/>Most uses first</label>
    <p role="status">{items.length} input rows in this view</p>
    <ul className="divide-y">{items.slice(start,start+10).map(r => <li key={r.source_row} className="py-2">
      <strong>Row {r.source_row} · {r.kind}</strong> · Uses {r.uses}
      {r.first_output && <> · First output {r.first_output} · Last output {r.last_output}</>}
    </li>)}</ul>
    <div className="flex gap-2 flex-wrap">
      <button className={csvButton} disabled={!page} onClick={()=>setPage(page-1)}>Earlier inputs</button>
      <button className={csvButton} disabled={start+10>=items.length} onClick={()=>setPage(page+1)}>More inputs</button>
      <button className={csvButton} disabled={!items.length}
        onClick={()=>saveReport(generateCsv(items),"source-usage.csv")}>Save source audit (CSV)</button>
    </div>
    <p>Audit downloads include all pages of this view, without field names or cell values. The merged CSV above stays complete.</p>
  </section>;
}

function Preview({ sheets, result }: { sheets: CsvSheets; result: Result }) {
  const [page, setPage] = useState(0);
  const [field, setField] = useState(0);
  const [reveal, setReveal] = useState(false);
  if (!result.sources) return <p role="alert">{result.error}</p>;
  const { sources, columns, csv, bytes } = result;
  const start = page * 20;
  const rows = sources.slice(start, start + 20).map((source, i) => {
    const text = outputCell(sheets, source, columns[field]);
    return { ...source, output: start + i + 1,
      value: !reveal ? "Hidden" : text === null ? "No match" : JSON.stringify(text.slice(0, 60)) + (text.length > 60 ? "…" : "") };
  });
  return <section className={panel + " [&_table]:min-w-96 [&_td:nth-child(2)]:min-w-32!"}>
    <h2 className="text-xl font-bold">Merged records</h2>
    <p role="status">Rows {start + 1}–{start + rows.length} of {sources.length} · {bytes.toLocaleString("en-US")} bytes</p>
    <label className="grid gap-1">Output field
      <select value={field} className={csvSelect} onChange={e => setField(Number(e.target.value))}>
        {columns.map((c, i) => <option key={i} value={i}>{c.name}</option>)}
      </select>
    </label>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={reveal} onChange={e => setReveal(e.target.checked)} />Show input values (first 60 characters)
    </label>
    <DataTable spec={spec} label="Joined source positions" rows={rows} />
    <p className="text-sm">Data row 1 follows the header. Matches follow left file order, then right file order within each match.
      Unmatched right rows appear last when included. Missing sides produce empty cells.</p>
    <div className="flex flex-wrap gap-2">
      <button className={csvButton} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
      <button className={csvButton} disabled={start + rows.length >= sources.length} onClick={() => setPage(page + 1)}>Next</button>
    </div>
    <p className="text-sm">The CSV contains full selected values from every page, even when hidden here.
      Formula-like text receives a leading apostrophe. Review before sharing.</p>
    <button className={csvButton} onClick={() => saveReport(csv, "merged-records.csv")}>Save merged CSV</button>
    <Usage sources={sources} sheets={sheets}/>
  </section>;
}

function Build({ sheets, plan, settings }: { sheets: CsvSheets; plan: Plan; settings: MergeOptions }) {
  const [result, setResult] = useState<Result | null>(null);
  const { rows, columns, warnings } = mergeLimits(plan, settings);
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Check the output</h2>
      <div role="status" className="space-y-2">
        <p className="font-semibold">{rows.toLocaleString("en-US")} rows × {columns} columns · {plan.output.Inner} matching pairs</p>
        {!!warnings.length && <ul className="list-disc space-y-1 pl-5">
          {warnings.map(message => <li key={message}>{message}</li>)}
        </ul>}
      </div>
      <p className="text-sm">Output must fit within {csvLimits.rows.toLocaleString("en-US")} rows, 100 columns, 200,000 cells and 2 MiB.
        A merge requires at least one match. No partial download is created.</p>
      <button className={csvButton} disabled={!!warnings.length} onClick={() => setResult(mergeCsv(sheets, plan, settings))}>
        Build preview
      </button>
    </section>
    {result && <Preview result={result} sheets={sheets} />}
  </>;
}

function Report(sheets: CsvSheets) {
  const [operation, setOperation] = useState<Operation>("Left");
  const [contract, setContract] = useState<Contract>("Many to one");
  const [left, setLeft] = useState(() => sheets.left.headers.map((_, i) => i));
  const [right, setRight] = useState(() => sheets.right.headers.map((_, i) => i));
  const [trace, setTrace] = useState(true);
  const settings = { operation, contract, left, right, trace };
  return <JoinKeys {...sheets}>{(plan, id) => <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose records and fields</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1">Join type
          <select className={csvSelect} value={operation} onChange={e => setOperation(e.target.value as Operation)}>
            {operations.map(op => <option key={op}>{op}</option>)}
          </select>
        </label>
        <label className="grid gap-1">Expected relationship
          <select className={csvSelect} value={contract} onChange={e => setContract(e.target.value as Contract)}>
            {contracts.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <p className="text-sm">Inner keeps only matches. Left or right also keeps unmatched records on that side.
        Full keeps both sides. Allow repeats creates every matching pair for a key.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Fields name="Left fields" headers={sheets.left.headers} selected={left} change={setLeft} />
        <Fields name="Right fields" headers={sheets.right.headers} selected={right} change={setRight} />
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={trace} onChange={e => setTrace(e.target.checked)} />Include original row numbers in the CSV
      </label>
      <p className="text-sm">Headers start with the side and original column number, such as L1_team.
        Long headers stop at 120 characters. Keys work even when excluded from the export.</p>
    </section>
    {plan && <Build key={id + JSON.stringify(settings)} plan={plan} sheets={sheets} settings={settings} />}
  </>}</JoinKeys>;
}

export default function CsvMerge() {
  return <CsvPair labels={["Left CSV", "Right CSV"]} sample={sampleJoin} Report={Report} />;
}
