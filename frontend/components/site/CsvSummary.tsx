"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { buttonVariants } from "@components/ui/buttonVariants";
import { markers } from "@lib/csvProfile";
import { groupBenchmarks, type Group, groupRows, measures, rankGroups, scores, summaryCsv, type Measure, type Sheet } from "@lib/csvSummary";
import { csv } from "@lib/workspaceQuery";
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

const fmt = (x: number | null) => x?.toLocaleString("en-US", { maximumSignificantDigits: 6 }) ?? "—";

function Benchmarks({ groups }: { groups: Group[] }) {
  const { count, pooled, typical, rows } = useMemo(() => groupBenchmarks(groups), [groups]);
  const [id, setId] = useState(0);
  const sample = rows.find(r => r.group_id === id) ?? rows[0];
  if (!sample) return <p>No numeric groups to compare.</p>;
  const index = rows.indexOf(sample);
  return <section className={panel} aria-label="Group benchmarks">
    <h2 className="text-xl font-bold">How much does one group affect the mean?</h2>
    <p>{count} numbers across {rows.length} qualifying groups · Mean by row {fmt(pooled)} · Mean by group {fmt(typical)}</p>
    <p>Only groups with numbers enter this comparison. Each group has one vote in the mean by group.</p>
    <div className="flex flex-wrap gap-2">
      <button className={button} disabled={!index} onClick={() => setId(rows[index-1].group_id)}>Previous mean</button>
      <button className={button} disabled={index === rows.length-1} onClick={() => setId(rows[index+1].group_id)}>Next mean</button>
    </div>
    <div role="status" className="space-y-1">
      <h3 className="font-bold">Group #{sample.group_id} · Rank {sample.rank} by mean</h3>
      <p>{sample.numeric} numbers · {fmt(sample.coverage_pct)}% of this group · {fmt(sample.weight_pct)}% of all qualifying numbers</p>
      <p>Mean {fmt(sample.mean)} · Range {fmt(sample.range)} · Mean minus median {fmt(sample.median_gap)}</p>
      {sample.peer_mean === null ? <p>Need two numeric groups to measure influence.</p> :
        <p>Other rows average {fmt(sample.peer_mean)} · Group minus others {fmt(sample.peer_gap)} · Including this group changes the overall mean by {fmt(sample.influence)}</p>}
    </div>
    <button className={button} onClick={() => save(csv(rows), "group-benchmarks.csv")}>Save benchmarks by ID (CSV)</button>
    <p>Contains statistics for every numeric group without field names or group labels.</p>
  </section>;
}

function save(data: string, filename: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([data], { type: "text/csv;charset=utf-8" }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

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
        <button className={button} disabled={!rows.length} onClick={() => save(summaryCsv(ranked, sheet.headers, config), 'group-summary.csv')}>Save groups (CSV)</button>
      </div>
      <p className="text-sm">Exports all qualifying groups and measures, with full group labels as JSON arrays. Review before sharing.</p>
    </section>
    <Benchmarks key={JSON.stringify(config)} groups={ranked}/>
  </>;
}

export default function CsvSummary() {
  return <CsvSource example={scores} report={Report} prompt="Practice scores ready. Try a split by venue or exclude the duplicate." />;
}
