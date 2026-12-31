"use client";

import { useMemo, useState } from "react";
import { attribute, thresholds } from "@lib/changeAttribution";
import { csvSelect, type CsvSheets } from "./CsvPair";
import { panel } from "./PublicDataPage";
import SquareSeries from "./SquareSeries";

type Props = CsvSheets & { a: number; b: number; shared: string[] };

function Analysis({ left, right, a, b, shared }: Props) {
  const [start, from] = useState("");
  const [end, to] = useState("");
  const [complete, confirm] = useState(false);
  const [second, choose] = useState("");
  const [group, selectGroup] = useState("");
  const [focus, selectField] = useState("");
  const [show, reveal] = useState(false);
  const report = useMemo(() => attribute(left, right, a, b, second, group), [left, right, a, b, second, group]);
  const { counts, fields } = report;
  const isolated = report.single.find(f => f.field === focus) ?? report.single[0];
  const reversed = !!start && !!end && start > end;
  return <>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="min-w-0">Baseline date<input type="date" className={csvSelect} value={start} onChange={e => from(e.target.value)} /></label>
      <label className="min-w-0">Replacement date<input type="date" className={csvSelect} value={end} onChange={e => to(e.target.value)} /></label>
      <label className="min-w-0">Additional identity field
        <select className={csvSelect} value={second} onChange={e => { choose(e.target.value); selectField(""); }}>
          <option value="">Primary keys alone</option>
          {shared.map(s => <option key={s}>{s}</option>)}
        </select>
      </label>
      <label className="min-w-0">Baseline group
        <select className={csvSelect} value={group} onChange={e => { selectGroup(e.target.value); reveal(false); }}>
          <option value="">All pairs</option>
          {shared.map(s => <option key={s}>{s}</option>)}
        </select>
      </label>
    </div>
    {reversed && <p role="alert">The baseline is newer. Check the file order before interpreting changes.</p>}
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={complete} onChange={e => confirm(e.target.checked)} /> Both extracts cover the same complete population
    </label>
    <div role="status">
      <p>Identity preview · {counts.Ambiguous} rows in collisions · {counts["Missing key"]} missing keys. Both are excluded.</p>
      <p className="font-semibold">{counts.Added} {complete && !reversed ? "inserted" : "only in replacement"} · {counts.Removed} {complete && !reversed ? "deleted" : "absent, deletion unconfirmed"} · {counts.Changed} revised</p>
    </div>
    {!!fields.length && report.groups.length > 0 ? <>
      <p>{report.formatting} records changed only in whitespace or year-first date formatting.
        {" "}{report.populated} newly populated cells · {report.newlyBlank} newly blank.</p>
      <p>Numeric edits hidden by absolute tolerance · {thresholds.map((v, i) => "±" + v + " hides " + report.hidden[i]).join(" · ")}.
        Uses plain decimals with up to nine integer and six fractional digits.</p>
      <SquareSeries metric="Changed pairs" label="field" rows={fields.map(f => ({ field: f.field, "Changed pairs": f.changes }))} />
      <label className="block">Only edit in this field
        <select className={csvSelect} value={isolated.field} onChange={e => selectField(e.target.value)}>
          {report.single.map(f => <option key={f.field} value={f.field}>{f.field} ({f.rows.length})</option>)}
        </select>
      </label>
      <p>Baseline data rows (first 20) · {isolated.rows.slice(0, 20).join(", ") || "None"}</p>
      {group && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={show} onChange={e => reveal(e.target.checked)} /> Show category values locally
      </label>}
      <p className="font-semibold">Highest change rates · first 20 of {report.groups.length} groups</p>
      <ol>{report.groups.slice(0, 20).map((g, i) => <li key={i}>
        {show ? JSON.stringify(g.label.slice(0, 80)) : "Group " + (i + 1)} · {g.revised} / {g.pairs} matched · {(g.revised * 100 / g.pairs).toFixed(1)}%
      </li>)}</ol>
    </> : <p>No matched pairs with comparable non-key fields.</p>}
  </>;
}

export default function ChangeAttribution(props: Props) {
  const [open, toggle] = useState(false);
  return <details className={panel + " [overflow-wrap:anywhere]"} onToggle={e => toggle(e.currentTarget.open)}>
    <summary className="cursor-pointer py-2 font-semibold">Attribute snapshot changes</summary>
    <p>Preview another identity using the current primary keys. The surrounding audit and CSV keep their original match rules.</p>
    {open && <Analysis {...props} />}
  </details>;
}
