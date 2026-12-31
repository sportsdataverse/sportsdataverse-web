"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import ChangeAttribution from "./ChangeAttribution";
import DataTable from "@components/DataTable";
import { fieldChanges, fieldChangesCsv, fieldEdits, diffCsv, outcomes, reconcile, sampleVersions } from "@lib/reconcile";
import CsvPair, { csvButton, csvSelect, KeySelect, saveReport, type CsvSheets } from "./CsvPair";
import { panel } from "./PublicDataPage";

type Result = ReturnType<typeof reconcile>;
type RecordView = { status: string; before: number | null; after: number | null; changes: number | null; field: string };
const spec = defineTable<RecordView>().columns(c => [
  c.text("status", { label: "Result" }), c.int("before", { label: "Before row" }),
  c.int("after", { label: "After row" }), c.int("changes", { label: "Edits" }),
  c.text("field", { label: "First edit" }),
]).build();

function preview(value: string) {
  return JSON.stringify(value.slice(0, 60)) + (value.length > 60 ? "…" : "");
}

function Changes({ result }: { result: Result }) {
  const [filter, setFilter] = useState("All");
  const [reveal, show] = useState(false);
  const [page, setPage] = useState(0);
  const filtered = useMemo(() => filter === "All" ? result.rows :
    result.rows.filter(row => row.status === filter), [result, filter]);
  const start = page * 20;
  const visible = filtered.slice(start, start + 20);
  return <section className={panel + " [&_table]:min-w-96"}>
    <h2 className="text-xl font-bold">Trace changes</h2>
    <label className="grid gap-1">Result filter
      <select className={csvSelect} value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
        <option value="All">All ({result.rows.length})</option>
        {outcomes.map(status => <option key={status} value={status}>{status} ({result.counts[status]})</option>)}
      </select>
    </label>
    <p className="text-sm">Data row 1 follows the header. The first edit follows the original column order.</p>
    <DataTable label="Compared rows" spec={spec} empty="No records match this filter."
      rows={visible.map(({ status, before, after, changes, first }) => ({
        status, before, after, changes, field: first?.field ?? "—",
      }))} />
    <div className="flex flex-wrap items-center gap-3">
      <p role="status">{filtered.length ? `Results ${start + 1}–${start + visible.length} of ${filtered.length}` : "0 results"}</p>
      <button className={csvButton} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
      <button className={csvButton} disabled={start + visible.length >= filtered.length} onClick={() => setPage(page + 1)}>Next</button>
    </div>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={reveal} onChange={e => show(e.target.checked)} />
      Include keys and first edit values in the preview and CSV
    </label>
    {reveal && <ol className="divide-y text-sm [overflow-wrap:anywhere]">
      {visible.map((r, i) => <li key={i} className="py-2">
        Result {start + i + 1} · Key <code>{preview(r.key)}</code>
        {r.first && <> · {r.first.field} from <code>{preview(r.first.from)}</code> to <code>{preview(r.first.to)}</code></>}
      </li>)}
    </ol>}
    <p className="text-sm">Preview values stop at 60 characters. The CSV covers every filtered result and includes
      field names{reveal ? ", full keys and full values for the first edit" : " only where a cell changed"}. Review before sharing.</p>
    <button className={csvButton} disabled={!filtered.length}
      onClick={() => saveReport(diffCsv(filtered, reveal), "csv-changes.csv")}>Save filtered CSV</button>
  </section>;
}

function FieldAudit({ result, left, right }: CsvSheets & { result: Result }) {
  const [index, select] = useState(() => Math.max(0,result.shared.findIndex(c => c.changes)));
  const [category, choose] = useState("All");
  const [start, jump] = useState(0);
  const [reveal, show] = useState(false);
  const field = result.shared[index].field;
  const { edits, counts, pairs, rate } = useMemo(() => fieldChanges(result,index,left,right),[result,index,left,right]);
  const rows = category === "All" ? edits : edits.filter(e => e.category === category);
  const page = rows.slice(start,start+15);
  return <section className={panel + " [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Audit a field</h2>
    <p>Find every edit to a shared field, even when another column changed first. Only unique key pairs count.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1">Audit field
        <select className={csvSelect} value={index} onChange={e=>{
          select(Number(e.target.value)); choose("All"); show(false); jump(0);
        }}>
          {result.shared.map((c,i)=><option key={c.field} value={i}>{c.field} ({c.changes})</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Edit type
        <select className={csvSelect} value={category} onChange={e=>{choose(e.target.value);jump(0);}}>
          <option value="All">All edits ({edits.length})</option>
          {fieldEdits.map(key=><option key={key} value={key}>{key} ({counts[key]})</option>)}
        </select>
      </label>
    </div>
    <p className="font-semibold">{rate === null ? "No unique pairs to audit." :
      edits.length + " of " + pairs + " pairs edited · " + rate.toFixed(2) + "%"}</p>
    <p className="text-sm">Whitespace alone counts as blank. Spacing checks leading and trailing spaces.
      Case compares lowercase text. Replacements include mixed edits.</p>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={reveal} onChange={e=>show(e.target.checked)}/>
      Show old and new values in this audit and its CSV
    </label>
    <p role="status">{rows.length ? "Edits " + (start+1) + "–" + (start+page.length) + " of " + rows.length : "No edits match this selection."}</p>
    <ol className="divide-y text-sm">{page.map(r=><li className="py-2" key={r.before_row}>
      <strong>{r.category}</strong> · Before row {r.before_row} → After row {r.after_row}
      {reveal && <p className="whitespace-pre-wrap"><code>{preview(r.from)}</code> → <code>{preview(r.to)}</code></p>}
    </li>)}</ol>
    <p className="text-sm">The CSV includes the field name and all matching edits.
      {reveal ? " Values are abbreviated in the preview and complete in the CSV." : " Keys and values are omitted."}</p>
    <div className="flex flex-wrap gap-3">
      {rows.length > 15 && <>
        <button className={csvButton} disabled={!start} onClick={()=>jump(start-15)}>Earlier edits</button>
        <button className={csvButton} disabled={start+15>=rows.length} onClick={()=>jump(start+15)}>Later edits</button>
      </>}
      <button className={csvButton} disabled={!rows.length}
        onClick={()=>saveReport(fieldChangesCsv(rows,field,reveal),"field-edits.csv")}>Save field edits CSV</button>
    </div>
  </section>;
}

function Report({ left, right }: CsvSheets) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const result = useMemo(() => reconcile(left, right, a, b), [left, right, a, b]);
  const { counts, added, removed, shared } = result;
  return <>
    <section className={panel + " [overflow-wrap:anywhere]"}>
      <h2 className="text-xl font-bold">Match records</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <KeySelect label="Before key" headers={left.headers} index={a} onSelect={setA} />
        <KeySelect label="After key" headers={right.headers} index={b} onSelect={setB} />
      </div>
      <p className="text-sm">Choose stable identifiers. Keys and cells match exactly, including case, spaces and leading zeros.
        Only shared non-key fields count toward edits.</p>
      <div role="status" className="space-y-1 tabular-nums">
        <p className="font-semibold">{counts.Added} added · {counts.Removed} removed · {counts.Changed} changed · {counts.Unchanged} unchanged</p>
        {!shared.length && <p>{counts["Key only"]} matched by key alone. No shared fields to compare.</p>}
        <p>Ambiguous rows · {counts.Ambiguous} · Missing keys · {counts["Missing key"]}</p>
        <p className="text-sm">Blank keys and keys repeated in either file stay unpaired. Each affected row is listed separately.</p>
      </div>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Shared fields · {shared.length} · {added.length} added · {removed.length} removed</summary>
        <p>New fields · {added.join(", ") || "None"}</p>
        <p>Retired fields · {removed.join(", ") || "None"}</p>
        {!!shared.length && <ul className="mt-2 divide-y text-sm">
          {shared.map(c => <li className="py-1" key={c.field}>{c.field} · {c.changes} of {counts.Changed + counts.Unchanged} pairs changed</li>)}
        </ul>}
      </details>
    </section>
    <ChangeAttribution key={"preview-"+a+":"+b} a={a} b={b} left={left} right={right} shared={shared.map(c => c.field)} />
    {!!shared.length && <FieldAudit key={"field-"+a+":"+b} result={result} left={left} right={right} />}
    <Changes key={a + ":" + b} result={result} />
  </>;
}

export default function Reconcile() {
  return <CsvPair labels={["Before CSV", "After CSV"]} sample={sampleVersions} Report={Report} />;
}
