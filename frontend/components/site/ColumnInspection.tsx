"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { inspectColumn } from "@lib/columnInspection";
import type { Row } from "@lib/workspaceQuery";
import { columnLabel } from "@lib/resultTable";

type Profile = ReturnType<typeof inspectColumn>;
const sourceSpec = defineTable<Profile["entries"][number]>().columns(c => [
  c.int("source", { label: "Source row" }),
  c.text("kind", { label: "Type" }),
  c.text("sample", { label: "Value", tooltip: true }),
  c.int("repeated", { label: "First in group" }),
]).build();
const field = "w-full min-w-0 max-w-full rounded-md border bg-background px-3 py-2 text-base min-h-11";
const summary = "cursor-pointer py-3 font-semibold";

function SourceRows({ entries, types, counts }: Profile) {
  const [selected, choose] = useState("All");
  const options = ["All", "Missing", "Repeated", ...types, ...(counts.Invalid ? ["Invalid"] : [])];
  const filter = options.includes(selected) ? selected : "All";
  const shown = entries.filter(row => {
    if (filter === "All") return true;
    if (filter === "Missing") return row.missing;
    if (filter === "Repeated") return row.repeated !== null;
    return row.kind === filter;
  });
  return <div className="space-y-3 pb-3">
    <label className="grid gap-1">Show source rows
      <select className={field} value={filter} onChange={e => choose(e.target.value)}>
        <option value="All">All rows</option>
        <option value="Missing">Missing or blank</option>
        <option value="Repeated">Repeated values</option>
        {types.map(type => <option key={type}>{type}</option>)}
        {!!counts.Invalid && <option>Invalid</option>}
      </select>
    </label>
    <p>Row numbers follow the original response. Equal values share the first row number in their group. Text is quoted. Nested content is omitted.</p>
    <DataTable key={filter} label="Column source rows" spec={sourceSpec} rows={shown} empty="No rows match this check."/>
  </div>;
}

function ProfileView({ rows, column }: { rows: Row[]; column: string }) {
  const profile = useMemo(() => inspectColumn(rows, column), [rows, column]);
  const { counts, filled, numeric, scalarCount, distinct, repeats, types, unique } = profile;
  const [showRows, toggle] = useState(false);
  return <>
    <div role="status" className="space-y-2 rounded-md bg-muted p-3 tabular-nums">
      <p><strong>{filled} of {rows.length} populated</strong> · {counts.Absent} absent · {counts.Null} null · {counts.Blank} blank{counts.Invalid ? ` · ${counts.Invalid} invalid` : ""}</p>
      {!!types.length && <p>{types.length > 1 ? "Mixed types" : "Type"} · {types.map(t => t + " (" + counts[t] + ")").join(" · ")}</p>}
      <p>{distinct} distinct values across {scalarCount} numbers, text entries and booleans. {repeats} {repeats === 1 ? "value occurs" : "values occur"} more than once.</p>
      {numeric && <p>{numeric.n === 1 ? `Only one number (${numeric.min}).` :
        `Numbers only (n = ${numeric.n}) · Min ${numeric.min} · Median ${numeric.median} · Max ${numeric.max}`}</p>}
    </div>
    <p><strong>Identifier check</strong> · {profile.unsafeIds ?
      "Some integers may have lost precision. Request identifiers as text before comparing them." : unique ? "Unique among these rows. Other pages may contain duplicates." :
      "Fails for this page. Each row needs a distinct, nonblank value of one type (number, text or boolean)."}</p>
    <details onToggle={e => toggle(e.currentTarget.open)}>
      <summary className={summary}>Source rows</summary>
      {showRows && <SourceRows {...profile}/>}
    </details>
  </>;
}

export default function ColumnInspection({ rows, labels }: { rows: Row[]; labels: string[] }) {
  const [open, toggle] = useState(false);
  const [selected, select] = useState(labels[0]);
  const column = labels.includes(selected) ? selected : labels[0];
  return <details className="mb-3 min-w-0 rounded-md border px-3 text-sm [overflow-wrap:anywhere]" onToggle={e => toggle(e.currentTarget.open)}>
    <summary className={summary}>Inspect columns</summary>
    {open && <div className="space-y-3">
      <p>Checks use all {rows.length} returned rows before table search or sorting. Text matches exactly, including case and spaces. No additional API calls.</p>
      <label className="grid min-w-0 gap-1">Column to inspect
        <select value={column} className={field} onChange={e => select(e.target.value)}>
          {labels.map(name => <option key={name} value={name}>{columnLabel(name)}</option>)}
        </select>
      </label>
      <ProfileView key={column} column={column} rows={rows}/>
    </div>}
  </details>;
}
