import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { csv } from "@lib/workspaceQuery";
import { countValues, frequencies, valueOrders, valueReport } from "@lib/fieldFrequency";
import { csvButton, csvSelect, saveReport } from "./CsvPair";
import { panel } from "./PublicDataPage";

type ValueRow = ReturnType<typeof valueReport>["rows"][number];
const spec = defineTable<ValueRow & { preview: string }>().columns(c => [
  c.text("preview", { label: "Value" }), c.int("occurrences", { label: "Count" }),
  c.text("share", { label: "Of filled" }), c.text("cumulative", { label: "Running share" }),
  c.text("type", { label: "Type" }), c.int("first", { label: "First row" }), c.int("last", { label: "Last row" }),
]).build();

export default function FieldFrequency({ records }: { records: Parameters<typeof countValues>[0] }) {
  const [frequency, choose] = useState<typeof frequencies[number]>("All values");
  const [order, sort] = useState<typeof valueOrders[number]>("Highest count");
  const [kind, restrict] = useState("All types");
  const [start, move] = useState(0);
  const [show, reveal] = useState(false);
  const counts = useMemo(() => countValues(records), [records]);
  const { rows, covered } = useMemo(() => valueReport(counts, frequency, order, kind), [counts, frequency, order, kind]);
  const visible = rows.slice(start, start + 15).map(row => {
    const value = records[row.first - 1].raw;
    return { ...row, preview: show ? JSON.stringify(value.slice(0, 60)) + (value.length > 60 ? "…" : "") : "Hidden" };
  });
  return <section className={panel}>
    <h2 className="text-xl font-bold">Value frequencies</h2>
    <p>Exact values only. Shares use every filled cell in the column, even after filtering.
      Most common includes all ties for the column’s highest count.</p>
    <div className="grid gap-2 sm:grid-cols-3">
      <label className="grid min-w-0 gap-1">Occurrences
        <select className={csvSelect} value={frequency} onChange={e => { choose(e.target.value as typeof frequency); move(0); }}>
          {frequencies.map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Value type
        <select className={csvSelect} value={kind} onChange={e => { restrict(e.target.value); move(0); }}>
          {["All types", "Number", "Text", "Boolean"].map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Value order
        <select className={csvSelect} value={order} onChange={e => { sort(e.target.value as typeof order); move(0); }}>
          {valueOrders.map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
    </div>
    <p role="status">{rows.length} of {counts.groups.length} distinct values · {covered} of {counts.filled} filled cells</p>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={show} onChange={e => reveal(e.target.checked)} />Preview values in counts (first 60 characters)
    </label>
    <DataTable label="Value counts" spec={spec} rows={visible} empty="No filled values match."/>
    {rows.length > 15 && <div className="flex flex-wrap items-center gap-2">
      <button className={csvButton} disabled={!start} onClick={() => move(start - 15)}>Earlier values</button>
      <span>{start + 1}–{start + visible.length} of {rows.length}</span>
      <button className={csvButton} disabled={start + visible.length >= rows.length} onClick={() => move(start + 15)}>Later values</button>
    </div>}
    {!!rows.length && <button className={csvButton} onClick={() => saveReport(csv(rows), "value-counts.csv")}>Save masked counts (CSV)</button>}
    <p className="text-sm">The download covers all matching values by first and last data row. It omits cell text and field names.</p>
  </section>;
}
