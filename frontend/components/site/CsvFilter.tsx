"use client";

import { useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { markers } from "@lib/csvProfile";
import { scores } from "@lib/csvSummary";
import {
  exportsList, filterExport, filterRows, initial, operators, reviewRows, takesValue,
  type Criteria, type Rule, type Report, type Result,
} from "@lib/csvFilter";
import CsvSource from "./CsvSource";
import { csvButton, csvSelect, KeySelect, saveReport, type CsvSheet } from "./CsvPair";
import { panel } from "./PublicDataPage";

const spec = defineTable<Result[number] & { cell: string }>().columns(c => [
  c.int("source", { label: "Source row" }), c.text("decision", { label: "Decision" }),
  c.text("reason", { label: "From" }), c.text("matched", { label: "Matched conditions" }),
  c.text("cell", { label: "Selected field" }),
]).build();
const tick = "flex min-h-11 items-center gap-2";

function Review({ sheet, report }: { sheet: CsvSheet; report: Report }) {
  const [field, inspect] = useState(0);
  const [start, jump] = useState(0);
  const [show, reveal] = useState(false);
  const [scope, filter] = useState("All");
  const [edits, edit] = useState(new Set<number>());
  const [history, record] = useState<number[]>([]);
  const [error, warn] = useState("");
  const rows = reviewRows(report, edits);
  const kept = rows.filter(r => r.decision === "Keep").length;
  const list = rows.filter(r => scope === "All" || r.decision === scope || r.reason === scope);
  const offset = Math.min(start, Math.max(0, Math.floor((list.length - 1) / 10) * 10));
  const page = list.slice(offset, offset + 10).map(r => {
    const s = sheet.rows[r.source - 1][field];
    const cell = show ? JSON.stringify(s.slice(0, 100)) + (s.length > 100 ? "…" : "") : "Hidden";
    return { ...r, cell };
  });
  function toggle(source: number, undo = false) {
    const next = new Set(edits);
    if (next.has(source)) next.delete(source);
    else next.add(source);
    edit(next);
    record(undo ? history.slice(0, -1) : [...history.slice(-99), source]);
    warn("");
  }
  function download(kind: typeof exportsList[number]) {
    const result = filterExport(sheet, rows, kind);
    if (result.csv === undefined) return warn(result.error);
    warn("");
    saveReport(result.csv, "filter-" + kind.toLowerCase() + ".csv");
  }
  return <section className={panel + " [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Review the split</h2>
    <p>Matches before combining conditions or reversing the selection</p>
    <ul>{report.counts.map((count, i) => <li key={i}>Condition {i + 1} · {count} of {rows.length}</li>)}</ul>
    <p role="status">{kept} kept · {rows.length - kept} rejected · {edits.size} manual changes</p>
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1">Review rows
        <select className={csvSelect} value={scope} onChange={e => { filter(e.target.value); jump(0); }}>
          {["All", "Keep", "Reject", "Manual"].map(s => <option key={s}>{s}</option>)}
        </select>
      </label>
      <KeySelect label="Inspect field" headers={sheet.headers} index={field} onSelect={inspect}/>
    </div>
    <label className={tick}><input type="checkbox" checked={show} onChange={e => reveal(e.target.checked)}/>Show values (first 100 characters)</label>
    {!!page.length ? <DataTable spec={spec} label="Row decisions" rows={page}/> : <p>No rows in this view. Choose All to review every row.</p>}
    {list.length > 10 && <div className="flex flex-wrap items-center gap-2">
      <button className={csvButton} disabled={!offset} onClick={() => jump(offset - 10)}>Previous rows</button>
      <span>{offset + 1}–{offset + page.length} of {list.length}</span>
      <button className={csvButton} disabled={offset + page.length >= list.length} onClick={() => jump(offset + 10)}>Next rows</button>
    </div>}
    <p>Change individual decisions or undo up to 100 recent changes.</p>
    <div className="flex flex-wrap gap-2">
      {page.map(r => <button key={r.source} className={csvButton} onClick={() => toggle(r.source)}>
        {r.decision === "Keep" ? "Reject" : "Keep"} row {r.source}
      </button>)}
      <button className={csvButton} disabled={!history.length} onClick={() => toggle(history[history.length - 1], true)}>Undo change</button>
    </div>
    <h3 className="font-semibold">Save results</h3>
    <p className="text-sm">Source rows start at 1 after the header. Downloads cover every page regardless of the review view.
      Both data files include full records in source order. Formula-like text, including signed numbers, gets a leading apostrophe.
      Each file is limited to 2 MiB. The decision log omits field names and values.</p>
    <div className="flex flex-wrap gap-2">
      {exportsList.map(kind => <button key={kind} className={csvButton} onClick={() => download(kind)}
        disabled={kind === "Kept" ? !kept : kind === "Rejected" && kept === rows.length}>Save {kind.toLowerCase()} CSV</button>)}
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}

function Configure({ sheet }: { sheet: CsvSheet }) {
  const [options, set] = useState<Criteria>(initial);
  const [report, run] = useState<ReturnType<typeof filterRows>>();
  const { rules } = options;
  function change(patch: Partial<Criteria>) {
    run(undefined);
    set({ ...options, ...patch });
  }
  function update(i: number, patch: Partial<Rule>) {
    change({ rules: rules.map((rule, j) => i === j ? { ...rule, ...patch } : rule) });
  }
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose conditions</h2>
      <p>Combine up to four conditions. Editing them clears previous results and manual changes.</p>
      {rules.map((r, i) => <fieldset key={i} className="min-w-0 space-y-2">
        <legend className="font-semibold">Condition {i + 1}</legend>
        <div className="grid min-w-0 gap-3 sm:grid-cols-3">
          <KeySelect label={"Field " + (i + 1)} headers={sheet.headers} index={r.field} onSelect={field => update(i, { field })}/>
          <label className="grid min-w-0 gap-1">Match {i + 1}
            <select className={csvSelect} value={r.op} onChange={e => update(i, { op: operators[e.target.selectedIndex] })}>
              {operators.map(op => <option key={op}>{op}</option>)}
            </select>
          </label>
          {takesValue(r.op) && <label className="grid min-w-0 gap-1">Value {i + 1}
            <input className={csvSelect} autoComplete="off" maxLength={240} value={r.value} onChange={e => update(i, { value: e.target.value })}/>
          </label>}
        </div>
        {rules.length > 1 && <button className={csvButton} onClick={() => change({ rules: rules.filter((_, j) => i !== j) })}>
          Remove condition {i + 1}
        </button>}
      </fieldset>)}
      <div className="flex flex-wrap gap-2">
        <button className={csvButton} disabled={rules.length >= 4} onClick={() => change({ rules: [...rules, initial.rules[0]] })}>Add condition</button>
        <button className={csvButton} onClick={() => change(initial)}>Reset conditions</button>
      </div>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Combine conditions
          <select className={csvSelect} value={options.mode} onChange={e => change({ mode: e.target.value === "All" ? "All" : "Any" })}>
            <option>All</option><option>Any</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Missing values
          <select className={csvSelect} value={options.marker} onChange={e => change({ marker: e.target.value })}>
            {markers.map(m => <option key={m} value={m}>{m ? "Blanks and " + m : "Blanks only"}</option>)}
          </select>
        </label>
      </div>
      <label className={tick}><input type="checkbox" checked={options.fold} onChange={e => change({ fold: e.target.checked })}/>Ignore case for text</label>
      <label className={tick}><input type="checkbox" checked={options.trim} onChange={e => change({ trim: e.target.checked })}/>Trim outer spaces before matching</label>
      <label className={tick}><input type="checkbox" checked={options.invert} onChange={e => change({ invert: e.target.checked })}/>Keep rows that do not match</label>
      <p className="text-sm">Only Missing matches blanks or an exact missing marker. At least and At most include the bound
        and use plain numbers. Padded codes like 001 stay text. Equals compares text exactly.</p>
      <button className={csvButton} disabled={!!report?.decisions} onClick={() => run(filterRows(sheet, options))}>Apply filter</button>
      {report?.error && <p role="alert">{report.error}</p>}
    </section>
    {report?.decisions && <Review sheet={sheet} report={report}/>}
  </>;
}

export default function CsvFilter() {
  return <CsvSource example={scores} prompt="Practice scores ready. Try points of at least 95 and team equal to North." report={Configure}/>;
}
