"use client";

import { useMemo, useRef, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { buttonVariants } from "@components/ui/buttonVariants";
import { markers, parseCsv, practiceCsv, profileColumn, profileCsv, ProfileIssue, readCsv } from "@lib/csvProfile";
import { control, panel } from "./PublicDataPage";

type Sheet = ReturnType<typeof parseCsv>;
type RecordCheck = ReturnType<typeof profileColumn>["records"][number];
const select = control + " min-h-11 min-w-0 max-sm:text-base";
const button = buttonVariants({ variant: "outline", className: "min-h-11" });
const spec = defineTable<Omit<RecordCheck, "raw"> & { sample: string }>().columns(c => [
  c.int("source", { label: "Row" }),
  c.text("type", { label: "Type" }),
  c.int("prior", { label: "Value origin" }),
  c.int("duplicate", { label: "Row origin" }),
  c.text("sample", { label: "Preview" }),
]).build();

function RecordChecks({ records }: { records: RecordCheck[] }) {
  const [filter, setFilter] = useState("All rows");
  const [page, setPage] = useState(0);
  const [reveal, show] = useState(false);
  const filtered = records.filter(r => {
    if (filter === "Missing") return r.type === "Blank" || r.type === "Null marker";
    if (filter === "Repeated values") return r.prior !== null;
    if (filter === "Duplicate rows") return r.duplicate !== null;
    return true;
  });
  const start = page * 20;
  const displayed = filtered.slice(start, start + 20).map(({ raw, ...info }) => ({
    ...info, sample: reveal ? JSON.stringify(raw.slice(0, 60)) + (raw.length > 60 ? "…" : "") : "Hidden",
  }));
  return <section className={panel}>
    <h2 className="text-xl font-bold">Locate issues</h2>
    <label className="grid gap-1">Row filter
      <select className={select} value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
        {["All rows", "Missing", "Repeated values", "Duplicate rows"].map(label => <option key={label}>{label}</option>)}
      </select>
    </label>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={reveal} onChange={e => show(e.target.checked)} />Show values (first 60 characters)
    </label>
    <p className="text-sm">Data row 1 follows the header. For repeats, “Value origin” points to the first matching
      cell in this column and “Row origin” points to the first identical record.</p>
    <DataTable label="Source records" spec={spec} rows={displayed} empty="No records match this filter."/>
    <div className="flex flex-wrap items-center gap-3">
      <span role="status">{filtered.length ? `Rows ${start + 1}–${start + displayed.length} of ${filtered.length}` : "0 rows"}</span>
      <button className={button} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
      <button className={button} disabled={start + displayed.length >= filtered.length} onClick={() => setPage(page + 1)}>Next</button>
    </div>
  </section>;
}

function count(n: number, label: string) {
  return n + " " + label + (n === 1 ? "" : "s");
}

function Report({ sheet }: { sheet: Sheet }) {
  const [index, focus] = useState(0);
  const [marker, setMarker] = useState("");
  const { summary: s, records } = useMemo(() => profileColumn(sheet, index, marker), [sheet, index, marker]);

  function save() {
    const url = URL.createObjectURL(new Blob([profileCsv(sheet, marker)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "column-profile.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <>
    <section className={panel + " [overflow-wrap:anywhere]"}>
      <h2 className="text-xl font-bold">Column profile</h2>
      <p>{count(s.rows, "data row")} · {count(sheet.headers.length, "column")} · {count(sheet.duplicates, "duplicate row")} after the first copy</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Column
          <select className={select} value={index} onChange={e => focus(Number(e.target.value))}>
            {sheet.headers.map((name, i) => <option key={i} value={i}>{name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Treat as null
          <select className={select} value={marker} onChange={e => setMarker(e.target.value)}>
            {markers.map(m => <option key={m} value={m}>{m || "No marker"}</option>)}
          </select>
        </label>
      </div>
      <div role="status" className="space-y-1 tabular-nums">
        <h3 className="font-semibold">{s.field} · {s.type}</h3>
        <p>{s.filled} filled · {s.missing} missing ({(100 * s.missing / s.rows).toFixed(1)}%)</p>
        <p>{s.blank} blank · {count(s.nulls, "null marker")}</p>
        <p>{count(s.distinct, "distinct value")} · {count(s.repeats, "repeat")} after the first</p>
        {!!s.numeric && <p>{s.numeric} numeric · Min {s.minimum} · Median {s.median} · Max {s.maximum}</p>}
        <p>{s.unique ? "Every row has a distinct, filled value here." : "This column alone cannot uniquely identify every row."}</p>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer py-3 font-medium">How the checks work</summary>
        <p>Values match exactly, including spaces and case. Blank or whitespace-only cells and the exact null marker
          count as missing and are excluded from distinct counts. Duplicate rows compare every original cell.</p>
        <p>Numeric summaries include only plain decimals and integers within safe precision. Padded IDs such as 001
          stay text. Uniqueness in this file does not guarantee a stable identifier.</p>
      </details>
      <button className={button} onClick={save}>Save column summary (CSV)</button>
      <p className="text-sm">Includes all column names, counts and numeric summaries. Review before sharing.</p>
    </section>
    <RecordChecks key={index + ":" + marker} records={records}/>
  </>;
}

export default function CsvProfiler() {
  const latest = useRef(0);
  const [sheet, setSheet] = useState<{ id: number; data: Sheet } | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function clear() {
    latest.current++;
    setSheet(null);
    setError("");
    setMessage("");
  }

  async function inspect(file?: File) {
    clear();
    const id = latest.current;
    setMessage("Reading CSV…");
    try {
      const text = file ? await readCsv(file) : practiceCsv;
      if (latest.current !== id) return;
      setSheet({ id, data: parseCsv(text) });
      setMessage(file ? "Local file ready." : "Practice scores ready. Select score and set NA as the null marker.");
    } catch (e) {
      if (latest.current !== id) return;
      setMessage("");
      setError(e instanceof ProfileIssue ? e.message : "Could not read this file. Choose another CSV.");
    }
  }

  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose data</h2>
      <p className="text-sm">Use a comma-separated UTF-8 file with a header, up to 2 MiB, 20,000 rows,
        100 columns and 200,000 data cells. No upload or account required.</p>
      <label className="grid gap-2 font-medium">Local CSV
        <input type="file" accept=".csv,text/csv" className="min-h-11 w-full min-w-0 rounded-md border p-2 text-sm"
          onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void inspect(file);
          }}/>
      </label>
      <div className="flex flex-wrap gap-2">
        <button className={button} onClick={() => inspect()}>Try practice scores</button>
        <button className={button} onClick={clear}>Clear data</button>
      </div>
      <p role="status">{message}</p>
      {error && <p role="alert">{error}</p>}
    </section>
    {sheet && <Report key={sheet.id} sheet={sheet.data}/>}
  </>;
}
