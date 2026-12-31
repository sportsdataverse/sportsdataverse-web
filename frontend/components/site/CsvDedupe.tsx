"use client";

import { useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { markers } from "@lib/csvProfile";
import {
  dedupe, dedupeExport, example, policies, winner,
  type Choices, type ExportKind, type Report, type Settings,
} from "@lib/csvDedupe";
import RetentionImpact from "./RetentionImpact";
import CsvSource from "./CsvSource";
import { csvButton, csvSelect, KeySelect, saveReport, type CsvSheet } from "./CsvPair";
import { panel } from "./PublicDataPage";

const spec = defineTable<{ row: number; filled: number; cell: string; decision: string }>().columns(c => [
  c.int("row", { label: "Source row" }), c.int("filled", { label: "Filled fields" }),
  c.text("cell", { label: "Selected value" }), c.text("decision", { label: "Decision" }),
]).build();

type Group = Report["repeats"][number];
function Compare({ sheet, group, retained, manual, choose }: {
  sheet: CsvSheet; group: Group; retained: number; manual: boolean; choose: (row?: number) => void;
}) {
  const [field, inspect] = useState(group.changed[0] ?? 0);
  const [start, jump] = useState(0);
  const [show, reveal] = useState(false);
  const rows = group.members.slice(start, start + 15).map(({ row, filled }) => {
    const s = sheet.rows[row - 1][field];
    const cell = show ? JSON.stringify(s.slice(0, 100)) + (s.length > 100 ? "…" : "") : "Hidden";
    return { row, filled, cell, decision: row === retained ? "Keep" : "Remove" };
  });
  return <div className="space-y-3">
    <p>Group {group.id} · {group.members.length} records · {group.changed.length ?
      "Differences in " + group.changed.map(i => sheet.headers[i]).join(", ") : "Identical records"}</p>
    <KeySelect label="Inspect field" headers={sheet.headers} index={field} onSelect={inspect}/>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={show} onChange={e => reveal(e.target.checked)}/>Show values (first 100 characters)
    </label>
    <DataTable spec={spec} label="Records with the same key" rows={rows} />
    {group.members.length > 15 && <div className="flex flex-wrap items-center gap-2">
      <button className={csvButton} disabled={!start} onClick={() => jump(start - 15)}>Earlier records</button>
      <span>{start + 1}–{start + rows.length} of {group.members.length}</span>
      <button className={csvButton} disabled={start + rows.length >= group.members.length}
        onClick={() => jump(start + 15)}>Later records</button>
    </div>}
    <p role="status">Keeping row {retained} · {manual ? "Your choice" : "Suggested"}</p>
    <div className="flex flex-wrap gap-2">
      {rows.map(r => <button className={csvButton} key={r.row} aria-pressed={manual && r.row === retained}
        onClick={() => choose(r.row)}>Keep row {r.row}</button>)}
      {manual && <button className={csvButton} onClick={() => choose()}>Use suggestion</button>}
    </div>
  </div>;
}

function Review({ sheet, report, marker }: { sheet: CsvSheet; report: Report; marker: string }) {
  const [choices, set] = useState<Choices>(new Map());
  const [strict, requireReview] = useState(true);
  const [conflicts, filter] = useState(false);
  const [index, navigate] = useState(0);
  const [error, warn] = useState("");
  const groups = conflicts ? report.repeats.filter(g => g.changed.length) : report.repeats;
  const group = groups[index];
  const unresolved = report.repeats.filter(g => g.changed.length && !choices.has(g.id));
  const blocked = strict && unresolved.length > 0;
  function choose(row?: number) {
    const next = new Map(choices);
    if (row == null) next.delete(group.id);
    else next.set(group.id, row);
    set(next);
    warn("");
  }
  function download(kind: ExportKind) {
    const result = dedupeExport(sheet, report, choices, kind);
    if (result.csv === undefined) return warn(result.error);
    warn("");
    saveReport(result.csv, "dedupe-" + kind.toLowerCase() + ".csv");
  }
  return <section className={panel + " [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Review duplicates</h2>
    <p role="status">{report.retained} retained · {report.removed} removed · {report.incomplete.length} incomplete keys kept separately</p>
    <p>{report.repeats.length} repeated keys · {report.conflicts} with differences · {unresolved.length} awaiting review</p>
    {!!report.conflicts && <RetentionImpact sheet={sheet} report={report} choices={choices} marker={marker} blocked={blocked}
      jump={id => navigate(groups.findIndex(g => g.id === id))}/>}
    {group && <>
      {!!report.conflicts && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={conflicts} onChange={e => { filter(e.target.checked); navigate(0); }}/>Only groups with differences
      </label>}
      <div className="flex flex-wrap items-center gap-2">
        <button className={csvButton} disabled={!index} onClick={() => navigate(index - 1)}>Previous group</button>
        <span>{index + 1} of {groups.length}</span>
        <button className={csvButton} disabled={index + 1 >= groups.length} onClick={() => navigate(index + 1)}>Next group</button>
        {!!unresolved.length && <button className={csvButton} onClick={() => navigate(groups.indexOf(unresolved[0]))}>First unresolved</button>}
      </div>
      <Compare key={group.id} sheet={sheet} group={group} retained={winner(group, choices)} manual={choices.has(group.id)} choose={choose}/>
      {!!report.conflicts && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={strict} onChange={e => requireReview(e.target.checked)}/>Require a choice for each conflict before export
      </label>}
    </>}
    <h3 className="font-semibold">Save results</h3>
    {blocked && <p>Choose a record to keep in each conflicting group, or allow suggestions.</p>}
    <p className="text-sm">Source rows start at 1 after the header. Both data files preserve input order and include full records.
      Formula-like text, including signed numbers, gets a leading apostrophe. Each file is limited to 2 MiB.
      The decision log maps every source row to its retained record without including cell values.</p>
    <div className="flex flex-wrap gap-2">
      {(["Retained", "Removed", "Decisions"] as const).map(kind =>
        <button key={kind} className={csvButton} disabled={blocked || (kind === "Removed" && !report.removed)}
          onClick={() => download(kind)}>Save {kind.toLowerCase()} CSV</button>)}
    </div>
    {error && <p role="alert">{error}</p>}
  </section>;
}

function Scan({ sheet, options }: { sheet: CsvSheet; options: Settings }) {
  const [result, find] = useState<ReturnType<typeof dedupe>>();
  if (!result) return <button className={csvButton} onClick={() => find(dedupe(sheet, options))}>Find repeats</button>;
  if (!result.repeats) return <p role="alert">{result.error}</p>;
  return <Review sheet={sheet} report={result} marker={options.marker}/>;
}

function Configure({ sheet }: { sheet: CsvSheet }) {
  const [options, set] = useState<Settings>({ key: 0, second: -1, trim: false, marker: "", policy: "Most complete" });
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose a key</h2>
      <p>Match one field or a pair. Rows with missing key parts are always kept separately. Changes reset any decisions.</p>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <KeySelect label="First field" headers={sheet.headers} index={options.key} onSelect={key => set({ ...options, key })}/>
        <label className="grid min-w-0 gap-1">Second field
          <select className={csvSelect} value={options.second} onChange={e => set({ ...options, second: Number(e.target.value) })}>
            <option value={-1}>None</option>
            {sheet.headers.map((name, i) => <option key={i} value={i}>{name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Suggested record
          <select className={csvSelect} value={options.policy} onChange={e => set({ ...options, policy: policies[e.target.selectedIndex] })}>
            {policies.map(p => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Missing values
          <select className={csvSelect} value={options.marker} onChange={e => set({ ...options, marker: e.target.value })}>
            {markers.map(m => <option key={m} value={m}>{m ? "Blanks and " + m : "Blanks only"}</option>)}
          </select>
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={options.trim} onChange={e => set({ ...options, trim: e.target.checked })}/>Trim outer spaces for key matching
      </label>
      <p className="text-sm">Case and leading zeros matter. Most complete counts filled fields in each original row and breaks ties
        in source order. Differences compare every original field, including key formatting.</p>
    </section>
    <Scan key={JSON.stringify(options)} sheet={sheet} options={options}/>
  </>;
}

export default function CsvDedupe() {
  return <CsvSource example={example} prompt="Practice scores ready. Pair id with season to keep different seasons separate." report={Configure}/>;
}
