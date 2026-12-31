"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { markers } from "@lib/csvProfile";
import { compareFields, driftExample, fieldCsv, filterFields, fingerprint, scopes } from "@lib/csvDrift";
import CsvPair, { csvButton, csvSelect, saveReport, type CsvSheets } from "./CsvPair";
import { panel } from "./PublicDataPage";

const spec = defineTable<{ field: string; change: string; types: string; delta: string }>().columns(c => [
  c.text("field", { label: "Previous / incoming" }), c.text("change", { label: "Checks" }),
  c.text("types", { label: "Types before / after" }), c.text("delta", { label: "Missing (pp)" }),
]).build();

function Results({ columns, marker, fold, tolerance }: {
  columns: NonNullable<ReturnType<typeof compareFields>>; marker: string; fold: boolean; tolerance: number;
}) {
  const [scope, select] = useState("All fields");
  const [search, find] = useState("");
  const [page, jump] = useState(0);
  const [names, include] = useState(false);
  const filtered = filterFields(columns, scope, search);
  const start = page * 10, visible = filtered.slice(start, start + 10);
  const rows = visible.map(({ before, after, changes, delta }) => ({
    field: (before?.field ?? "—") + " / " + (after?.field ?? "—"),
    change: changes.join(", ") || "Stable",
    types: (before?.types ?? "—") + " / " + (after?.types ?? "—"),
    delta: delta === null ? "—" : delta.toFixed(2),
  }));
  return <section className={panel + " [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Field review</h2>
    <p role="status">{columns.filter(c => c.changes.length).length} of {columns.length} fields flagged</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1">Check
        <select className={csvSelect} value={scope} onChange={e => { select(e.target.value); jump(0); }}>
          {scopes.map(s => <option key={s} value={s}>{s} ({filterFields(columns, s, "").length})</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Find a field
        <input className={csvSelect} type="search" value={search} maxLength={120}
          onChange={e => { find(e.target.value); jump(0); }}/>
      </label>
    </div>
    <p className="text-sm">Missing shows the incoming rate minus the previous rate in percentage points (pp).
      Key lost means a previously complete, unique field now has missing or repeated values.
      Stable means no selected check flagged a change.</p>
    <DataTable spec={spec} label="Field differences" rows={rows} empty="No matching fields. Try a different check or search." />
    <div className="flex flex-wrap items-center gap-3">
      <span role="status">{filtered.length ? `Fields ${start + 1}–${start + rows.length} of ${filtered.length}` : "0 fields"}</span>
      <button className={csvButton} disabled={!page} onClick={() => jump(page - 1)}>Previous</button>
      <button className={csvButton} disabled={start + 10 >= filtered.length} onClick={() => jump(page + 1)}>Next</button>
    </div>
    {visible.map(({ before, after }) => <details key={before ? "a" + before.position : "b" + after!.position}>
      <summary className="cursor-pointer py-3 font-medium">Inspect {before?.field ?? after?.field}</summary>
      {[before, after].map((c, i) => <p key={i} className="py-1 text-sm">
        <strong>{i ? "Incoming" : "Previous"}</strong> · {c ?
          `Column ${c.position} · ${c.missing} missing of ${c.rows} · ${c.distinct} distinct · ${c.repeats} repeat rows` : "Absent"}
      </p>)}
    </details>)}
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={names} onChange={e => include(e.target.checked)}/>Include field names in the download
    </label>
    <button className={csvButton} disabled={!filtered.length} onClick={() =>
      saveReport(fieldCsv(filtered, names, marker, fold, tolerance), "schema-changes.csv")}>Save filtered report (CSV)</button>
    <p className="text-sm">Includes every matching field across all pages. Column positions start at one. Source records stay out of the report.</p>
  </section>;
}

function Inspect({ left, right }: CsvSheets) {
  const [marker, choose] = useState("");
  const [fold, ignore] = useState(false);
  const [limit, setLimit] = useState(0);
  const [a, b] = useMemo(() => [fingerprint(left, marker), fingerprint(right, marker)], [left, right, marker]);
  const columns = compareFields(a, b, fold, limit);
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Compare deliveries</h2>
      <p>Previous · {left.rows.length} rows and {a.length} fields<br/>Incoming · {right.rows.length} rows and {b.length} fields</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Missing values
          <select className={csvSelect} value={marker} onChange={e => choose(e.target.value)}>
            {markers.map(m => <option key={m} value={m}>{m || "Blanks only"}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Flag missing rate increases above
          <select className={csvSelect} value={limit} onChange={e => setLimit(Number(e.target.value))}>
            {[0, 1, 5, 10, 25, 50].map(n => <option key={n} value={n}>{n} pp</option>)}
          </select>
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={fold} onChange={e => ignore(e.target.checked)}/>Ignore case when matching headers
      </label>
      <p className="text-sm">Headers are trimmed. Values match exactly. Blanks always count as missing.
        Types reflect observed values, including padded IDs as text. An absent field has no rate.</p>
    </section>
    {columns ? <Results key={JSON.stringify([marker, fold, limit])} columns={columns} marker={marker} fold={fold} tolerance={limit}/> :
      <p role="alert">Several headers match when ignoring case. Match exactly or rename the ambiguous columns.</p>}
  </>;
}

export default function SchemaReview() {
  return <CsvPair labels={["Previous CSV", "Incoming CSV"]} sample={driftExample} Report={Inspect}/>;
}
