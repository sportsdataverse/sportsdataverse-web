"use client";

import { useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { markers } from "@lib/csvProfile";
import { measures, type Measure, type Sheet } from "@lib/csvSummary";
import { csv as toCsv } from "@lib/workspaceQuery";
import { examplePivot, pivotChanges, pivot, type PivotOptions } from "@lib/csvPivot";
import CsvSource from "./CsvSource";
import { csvButton, csvSelect, KeySelect, saveReport } from "./CsvPair";
import { panel } from "./PublicDataPage";

const short = (s: string) => JSON.stringify(s.slice(0, 50)) + (s.length > 50 ? "…" : "");

function Changes({ matrix, labels, show, measure }: {
  matrix: NonNullable<ReturnType<typeof pivot>["matrix"]>; labels: string[]; show: boolean; measure: Measure;
}) {
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(1);
  const [filter, setFilter] = useState("All");
  const [page, setPage] = useState(0);
  const [largest, setLargest] = useState(false);
  const all = pivotChanges(matrix, from, to, measure);
  const rows = all.filter(r => filter === "All" || r.status === filter);
  if (largest) rows.sort((a,b) => (b.change === null ? -1 : Math.abs(b.change)) - (a.change === null ? -1 : Math.abs(a.change)));
  const options = labels.map((s,i) => <option key={i} value={i}>Col {i+1} {show ? short(s) : ""}</option>);
  const start = page*10;
  return <section aria-label="Pivot comparison" className="space-y-3 border-t pt-4 [overflow-wrap:anywhere]">
    <h3 className="text-lg font-bold">Compare two columns</h3>
    <div className="grid gap-3 sm:grid-cols-3" onChange={()=>setPage(0)}>
      <label className="grid min-w-0 gap-1">Baseline<select className={csvSelect} value={from}
        onChange={e=>setFrom(Number(e.target.value))}>{options}</select></label>
      <label className="grid min-w-0 gap-1">Compare with<select className={csvSelect} value={to}
        onChange={e=>setTo(Number(e.target.value))}>{options}</select></label>
      <label className="grid min-w-0 gap-1">Change type<select className={csvSelect} value={filter}
        onChange={e=>setFilter(e.target.value)}>
        {["All","Increase","Decrease","Unchanged","Absent pair","No result"].map(k =>
          <option value={k} key={k}>{k} ({k==="All" ? all.length : all.filter(r=>r.status===k).length})</option>)}
      </select></label>
    </div>
    <button className={csvButton} onClick={()=>{setFrom(to);setTo(from);setPage(0)}}>Reverse comparison</button>
    <label className="flex min-h-11 gap-2 items-center">
      <input type="checkbox" checked={largest} onChange={e=>{setLargest(e.target.checked);setPage(0)}}/>Largest absolute change first
    </label>
    <p>Only observed pairs with a result can be compared, even with zero fill. Percent divides change by the absolute baseline. A zero baseline has no percent.</p>
    <p role="status">{from===to ? "Choose different columns." : rows.length+" rows in comparison · "+all.filter(r=>r.change !== null).length+" comparable overall"}</p>
    <ol className="divide-y">{rows.slice(start,start+10).map(r=><li className="py-2" key={r.row}>
      <strong>Row {r.row} {show && short(matrix[r.row-1].key)} · {r.status}</strong>
      <p>{r.baseline ?? "—"} → {r.comparison ?? "—"} · Change {r.change ?? "—"} · {r.percent === null ? "—" : r.percent.toFixed(2)+"%"}</p>
    </li>)}</ol>
    <div className="flex gap-2 flex-wrap">
      <button className={csvButton} disabled={!page} onClick={()=>setPage(page-1)}>Earlier comparisons</button>
      <button className={csvButton} disabled={start+10>=rows.length} onClick={()=>setPage(page+1)}>More comparisons</button>
      <button className={csvButton} disabled={!rows.length} onClick={()=>saveReport(toCsv(rows),"pivot-comparison.csv")}>Save comparison by ID (CSV)</button>
    </div>
    <p>Includes statistics from all filtered pages without row or column labels.</p>
  </section>;
}

function Preview({ sheet, options }: { sheet: Sheet; options: PivotOptions }) {
  const [result, setResult] = useState<ReturnType<typeof pivot>>();
  const [page, jump] = useState(0);
  const [offset, move] = useState(0);
  const [show, reveal] = useState(false);
  if (!result) return <button className={csvButton} onClick={() => setResult(pivot(sheet, options))}>Build pivot</button>;
  if (!result.matrix) return <p role="alert">{result.error}</p>;
  const { labels, matrix, stats, blocked, csv } = result;
  const start = page * 15;
  const pageLabels = labels.slice(offset, offset + 4);
  const spec = defineTable<Record<string, string>>().columns(c => [
    c.text("key", { label: "Row" }),
    ...pageLabels.map((name, i) => c.text("v" + i, { label: show ? short(name) : "Col " + (offset + i + 1) })),
  ]).build();
  const rows = matrix.slice(start, start + 15).map(({ key, values }, i) => {
    const row: Record<string, string> = { key: show ? short(key) : String(start + i + 1) };
    pageLabels.forEach((_, j) => { row["v" + j] = String(values[offset + j] ?? "—"); });
    return row;
  });
  return <div className="space-y-3">
    <h3 className="font-semibold">{options.measure} by {sheet.headers[options.row]} and {sheet.headers[options.column]}</h3>
    <p role="status">{stats.used} records used · {stats.skipped} without labels · {stats.removed} exact repeats removed</p>
    <p>{stats.collisions} repeated pairs · {stats.absent} absent pairs</p>
    {options.measure !== "Rows" && <p>{stats.missingValues} missing values · {stats.other} other nonnumeric values</p>}
    {blocked && <p role="alert">{blocked}</p>}
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={show} onChange={e => reveal(e.target.checked)} />Show labels (first 50 characters)
    </label>
    <p className="text-sm" role="status">Rows {start + 1}–{start + rows.length} of {matrix.length} · Columns {offset + 1}–{offset + pageLabels.length} of {labels.length}</p>
    <DataTable label="Pivot values" spec={spec} rows={rows} />
    <p className="text-sm">A dash means no result. Repeated pairs use the selected calculation in this preview.</p>
    <div className="flex flex-wrap gap-2">
      {matrix.length > 15 && <>
        <button className={csvButton} disabled={!page} onClick={() => jump(page - 1)}>Previous rows</button>
        <button className={csvButton} disabled={start + 15 >= matrix.length} onClick={() => jump(page + 1)}>Next rows</button>
      </>}
      {labels.length > 4 && <>
        <button className={csvButton} disabled={!offset} onClick={() => move(offset - 4)}>Previous columns</button>
        <button className={csvButton} disabled={offset + 4 >= labels.length} onClick={() => move(offset + 4)}>Next columns</button>
      </>}
    </div>
    {csv && <>
      <p className="text-sm">All pages and full labels are included even when hidden. Formula-like labels get a leading apostrophe.
        The file uses {result.bytes.toLocaleString("en-US")} bytes.</p>
      <button className={csvButton} onClick={() => saveReport(csv, "pivot.csv")}>Save pivot CSV</button>
      {labels.length > 1 && <Changes matrix={matrix} labels={labels} show={show} measure={options.measure}/>}
    </>}
  </div>;
}

function Report({ sheet }: { sheet: Sheet }) {
  const [options, set] = useState<PivotOptions>({
    row: 0, column: 1, value: Math.min(2, sheet.headers.length - 1), measure: "Rows", marker: "",
    unique: false, strict: false, skip: true, zero: false, sorted: false,
  });
  if (sheet.headers.length < 2) return <p role="alert">Choose a CSV with at least two fields.</p>;
  return <>
    <section className={panel + " [overflow-wrap:anywhere]"}>
      <h2 className="text-xl font-bold">Arrange the table</h2>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <KeySelect headers={sheet.headers} label="Rows" index={options.row} onSelect={row => set({ ...options, row })}/>
        <KeySelect headers={sheet.headers} label="Columns" index={options.column} onSelect={column => set({ ...options, column })}/>
        <label className="grid min-w-0 gap-1">Calculation
          <select className={csvSelect} value={options.measure} onChange={e => set({ ...options, measure: e.target.value as Measure })}>
            {measures.map(m => <option key={m}>{m}</option>)}
          </select>
        </label>
        {options.measure !== "Rows" && <KeySelect headers={sheet.headers} label="Values" index={options.value}
          onSelect={value => set({ ...options, value })}/>}
        <label className="grid min-w-0 gap-1">Missing values
          <select className={csvSelect} value={options.marker} onChange={e => set({ ...options, marker: e.target.value })}>
            {markers.map(m => <option key={m} value={m}>{m ? "Blanks and " + m : "Blanks only"}</option>)}
          </select>
        </label>
        <button className={csvButton + " self-end"} onClick={() => set({ ...options, row: options.column, column: options.row })}>Swap axes</button>
      </div>
      <p className="text-sm">Rows counts every retained record. Arithmetic uses plain decimal numbers only, skipping missing values,
        padded codes and other text. Numeric, Missing and Other count those three categories separately.</p>
      {([
        ["unique", "Remove exact duplicate records before grouping"],
        ["strict", "Block download for repeated row and column pairs"],
        ["skip", "Skip records with missing labels"],
        ["zero", "Fill absent pairs with zero"],
        ["sorted", "Sort both axes as text instead of first appearance"],
      ] as const).map(([k, label]) => <label key={k} className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={options[k]} onChange={e => set({ ...options, [k]: e.target.checked })}/>{label}
      </label>)}
      <p className="text-sm">The marker applies to labels and values. Labels match exactly. Zero fill only affects pairs with
        no records. A recorded pair without numbers still has an empty arithmetic result.</p>
    </section>
    <section className={panel + " [overflow-wrap:anywhere]"}>
      <h2 className="text-xl font-bold">Check and export</h2>
      <p className="text-sm">Up to 99 column labels, 200,000 cells including row keys and 2 MiB for export.</p>
      <Preview key={JSON.stringify(options)} sheet={sheet} options={options}/>
    </section>
  </>;
}

export default function CsvPivot() {
  return <CsvSource example={examplePivot} prompt="Practice scores ready. Choose Mean to compare teams by season." report={Report}/>;
}
