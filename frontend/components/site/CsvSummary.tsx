"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { buttonVariants } from "@components/ui/buttonVariants";
import { markers } from "@lib/csvProfile";
import { groupRows, measures, rankGroups, scores, summaryCsv, type Measure, type Sheet } from "@lib/csvSummary";
import CsvSource from "./CsvSource";
import { control, panel } from "./PublicDataPage";
import SquareSeries from "./SquareSeries";

const select = control + " min-h-11 min-w-0 max-sm:text-base";
const button = buttonVariants({ variant: "outline", className: "min-h-11" });
const spec = defineTable<{ id: number; name: string; result: string; Rows: number; Numeric: number; Missing: number; Other: number }>()
  .columns(c => [
    c.int("id", { label: "ID" }), c.text("name", { label: "Group" }), c.text("result", { label: "Result" }),
    c.int("Rows"), c.int("Numeric"), c.int("Missing"), c.int("Other"),
  ]).build();

function Report({ sheet }: { sheet: Sheet }) {
  const [group, setGroup] = useState(0);
  const [split, setSplit] = useState(-1);
  const [field, setField] = useState(sheet.headers.length - 1);
  const [marker, setMarker] = useState("");
  const [unique, setUnique] = useState(false);
  const [metric, setMetric] = useState<Measure>("Mean");
  const [ascending, setAscending] = useState(false);
  const [minimum, setMinimum] = useState(0);
  const [page, setPage] = useState(0);
  const config = useMemo(() => ({ group, split, field, marker, unique }), [group, split, field, marker, unique]);
  const groups = useMemo(() => groupRows(sheet, config), [sheet, config]);
  const ranked = useMemo(() => rankGroups(groups, metric, minimum, ascending), [groups, metric, minimum, ascending]);
  const start = page * 20;
  const rows = ranked.slice(start, start + 20);
  const fields = sheet.headers.map((name, i) => <option key={i} value={i}>{name}</option>);

  function save() {
    const blob = new Blob([summaryCsv(ranked, sheet.headers, config)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "group-summary.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Group the rows</h2>
      <fieldset className="grid min-w-0 gap-3 sm:grid-cols-3 [&>label]:grid [&>label]:min-w-0 [&>label]:gap-1"
        onChange={() => setPage(0)}>
        <legend className="sr-only">Summary settings</legend>
        <label>Group by<select className={select} value={group} onChange={e => {
          const next = Number(e.target.value);
          if (split === next) setSplit(-1);
          setGroup(next);
        }}>{fields}</select></label>
        <label>Split by<select className={select} value={split} onChange={e => setSplit(Number(e.target.value))}>
          <option value={-1}>No split</option>{fields.filter((_, i) => i !== group)}
        </select></label>
        <label>Value column<select className={select} value={field} onChange={e => setField(Number(e.target.value))}>{fields}</select></label>
        <label>Measure<select className={select} value={metric} onChange={e => setMetric(e.target.value as Measure)}>
          {measures.map(m => <option key={m}>{m}</option>)}
        </select></label>
        <label>Null marker<select className={select} value={marker} onChange={e => setMarker(e.target.value)}>
          {markers.map(m => <option key={m} value={m}>{m || "Blanks only"}</option>)}
        </select></label>
        <label>Minimum numeric rows<select className={select} value={minimum} onChange={e => setMinimum(Number(e.target.value))}>
          {[0, 1, 2, 5, 10, 25, 50, 100].map(n => <option key={n}>{n}</option>)}
        </select></label>
        <div className="flex flex-wrap gap-x-5 sm:col-span-3">
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={unique}
            onChange={e => setUnique(e.target.checked)} />Skip identical repeats ({sheet.duplicates})</label>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={ascending}
            onChange={e => setAscending(e.target.checked)} />Lowest first</label>
        </div>
      </fieldset>
      <p className="text-sm">Groups match exact text, including blanks. Only plain numbers contribute to calculations.
        Blanks and the exact null marker count as missing in the value column. Other values include padded IDs and text.</p>
    </section>
    <section className={panel + " [&_th]:whitespace-nowrap [&_td:nth-child(2)]:min-w-32! [&_td:nth-child(3)]:whitespace-nowrap"}>
      <h2 className="text-xl font-bold [overflow-wrap:anywhere]">{metric} · {sheet.headers[field]}</h2>
      <p role="status">{rows.length ? "Groups " + (start + 1) + "–" + (start + rows.length) + " of " + ranked.length : "No qualifying groups"} · {groups.length - ranked.length} filtered out</p>
      <SquareSeries metric={metric} label="group" rows={rows.map(r => ({ group: "#" + r.id, [metric]: r[metric] }))} />
      <DataTable label="Grouped results" spec={spec} empty="Lower the minimum or choose another value column."
        rows={rows.map(r => ({
          id: r.id, name: r.labels.map(v => JSON.stringify(v.slice(0, 60)) + (v.length > 60 ? "…" : "")).join(" / "),
          result: r[metric]?.toLocaleString("en-US", { maximumSignificantDigits: 8 }) ?? "—",
          Rows: r.Rows, Numeric: r.Numeric, Missing: r.Missing, Other: r.Other,
        }))} />
      <p className="text-sm">Group IDs follow first appearance. The chart skips undefined results (—).
        Labels show up to 60 characters per field. Results are rounded for display.</p>
      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
        <button className={button} disabled={start + rows.length >= ranked.length} onClick={() => setPage(page + 1)}>Next</button>
        <button className={button} disabled={!rows.length} onClick={save}>Save groups (CSV)</button>
      </div>
      <p className="text-sm">Exports all qualifying groups and measures, with full group labels as JSON arrays. Review before sharing.</p>
    </section>
  </>;
}

export default function CsvSummary() {
  return <CsvSource example={scores} report={Report} prompt="Practice scores ready. Try a split by venue or exclude the duplicate." />;
}
