"use client";

import dynamic from "next/dynamic";
import { useMemo, useRef, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { markers, ProfileIssue } from "@lib/csvProfile";
import {
  checks, examples, repairImpact, repairQueue, repairCsv, type QueueChoice, issuesCsv, readRules, ruleIssue, ruleLimit, validateRows, type Rule, type RuleSet,
} from "@lib/csvRules";
import CsvSource from "./CsvSource";
import { csvButton, csvSelect, saveReport, type CsvSheet } from "./CsvPair";
import { panel } from "./PublicDataPage";

const spec = defineTable<{ row: number; checks: string; sample: string }>().columns(c => [
  c.int("row", { label: "Source row" }), c.text("checks", { label: "Failed checks" }), c.text("sample", { label: "Preview" }),
]).build();

const label = (rule: Rule, i: number) => "R" + (i + 1) + " · " + rule.field + " · " + rule.check +
  (rule.value ? " " + rule.value.split("\n").join(" / ") : "");

function Issues({ report, sheet, rules }: {
  report: ReturnType<typeof validateRows>; sheet: CsvSheet; rules: Rule[];
}) {
  const [filter, setFilter] = useState(0);
  const [page, setPage] = useState(0);
  const [show, reveal] = useState(false);
  const [planned, plan] = useState<number[]>([]);
  const [view, choose] = useState<QueueChoice>("All");
  const [priority, prioritize] = useState(false);
  const impact = useMemo(() => repairImpact(report,planned),[report,planned]);
  const filtered = useMemo(() => repairQueue(impact.rows,view,filter,priority),[impact,view,filter,priority]);
  const {counts} = impact;
  function resetView() {
    setPage(0);
    reveal(false);
  }
  const start = 20 * page;
  const rows = filtered.slice(start, start + 20).map(({ row, ids }) => {
    const id = filter || ids[0];
    const raw = sheet.rows[row - 1][sheet.headers.indexOf(rules[id - 1].field)];
    return { row, checks: ids.map(n => "R" + n).join(", "),
      sample: show ? "R" + id + " · " + JSON.stringify(raw.slice(0, 60)) + (raw.length > 60 ? "…" : "") : "Hidden" };
  });
  return <section className={panel}>
    <h2 className="text-xl font-bold">Check results</h2>
    <p role="status">{report.passed} {report.passed === 1 ? "row" : "rows"} passed · {report.issues.length} flagged · {sheet.rows.length} checked</p>
    <fieldset className="min-w-0 space-y-2 rounded-md border p-3">
      <legend className="px-1 font-semibold">Plan repairs</legend>
      <p>{impact.total} failed checks across {counts.All} rows · {counts.Multiple} rows with overlapping issues</p>
      <p className="text-sm">Select rules you intend to address. Counts cover all flagged rows, before filtering.
        This plan does not edit the file. Validate again after making changes.</p>
      <div className="grid gap-x-3 sm:grid-cols-2">
        {rules.map((rule,i)=><label key={i} className="flex min-h-11 items-center gap-2 [overflow-wrap:anywhere]">
          <input type="checkbox" checked={planned.includes(i+1)} onChange={e=>{
            plan(e.target.checked ? [...planned,i+1] : planned.filter(id=>id!==i+1));
            resetView();
          }}/>
          Plan R{i+1} · {rule.field} · {rule.check} ({report.counts[i]})
        </label>)}
      </div>
      <p role="status">{counts.Covered} fully covered · {counts.Partial} partly covered · {counts.Untouched} untouched</p>
      <button className={csvButton} disabled={!planned.length} onClick={()=>{
        plan([]); choose("All"); setFilter(0); prioritize(false); resetView();
      }}>Clear repair plan</button>
    </fieldset>
    <label className="grid min-w-0 gap-1">Row group
      <select className={csvSelect} value={view} onChange={e=>{choose(e.target.value as QueueChoice);resetView();}}>
        <option value="All">All flagged rows</option>
        <option value="Single">One failure</option>
        <option value="Multiple">Multiple failures</option>
        <option value="Covered">Fully covered by plan</option>
        <option value="Partial">Partly covered by plan</option>
        <option value="Untouched">Untouched by plan</option>
      </select>
    </label>
    <label className="grid min-w-0 gap-1">Failed rule
      <select className={csvSelect} value={filter}
        onChange={e => { setFilter(Number(e.target.value)); setPage(0); reveal(false); }}>
        <option value={0}>All flagged rows</option>
        {rules.map((r, i) => <option key={i} value={i + 1}>{label(r, i)}</option>)}
      </select>
    </label>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={priority} onChange={e=>{prioritize(e.target.checked); resetView();}}/>
      Most failures first
    </label>
    <p className="text-sm">Each source row appears once with all its failures. Row 1 follows the header.</p>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={show} onChange={e => reveal(e.target.checked)} />
      Show the {filter ? "selected" : "first"} failed value (up to 60 characters)
    </label>
    <DataTable spec={spec} label="Flagged records" rows={rows} empty="No flagged records for this selection." />
    <div className="flex flex-wrap items-center gap-2">
      <span role="status">{filtered.length ? `Rows ${start + 1}–${start + rows.length} of ${filtered.length}` : "0 rows"}</span>
      <button className={csvButton} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
      <button className={csvButton} disabled={start + rows.length >= filtered.length} onClick={() => setPage(page + 1)}>Next</button>
    </div>
    {planned.length > 0 && <div className="space-y-2">
      <p className="font-semibold">Still to address on this page</p>
      <ol className="text-sm">{filtered.slice(start,start+20).map(r=>
        <li key={r.row}>Row {r.row} · {r.left.length ? r.left.map(id=>"R"+id).join(", ") : "All failures planned"}</li>)}</ol>
      <button className={csvButton} disabled={!filtered.length}
        onClick={() => saveReport(repairCsv(filtered), "validation-repairs.csv")}>Save filtered repair plan</button>
      <p className="text-sm">Includes matching row numbers and failed, planned and remaining rule numbers. Keep the rule set for reference.</p>
    </div>}
    <button className={csvButton} disabled={!filtered.length}
      onClick={() => saveReport(issuesCsv(filtered, sheet, rules), "validation-issues.csv")}>Save filtered issues (CSV)</button>
    <p className="text-sm">Exports all filtered rows using rule numbers (R) and column positions (C) starting at one.
      Field names and cell values stay out of the file.</p>
  </section>;
}

function Transfer({ settings, headers, replace }: {
  settings: RuleSet; headers: string[]; replace: (s: RuleSet) => void;
}) {
  const latest = useRef(0);
  const [pending, setPending] = useState<RuleSet | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  async function load(file: File) {
    const ticket = ++latest.current;
    setPending(null);
    setError("");
    setLoading(true);
    try {
      const rules = await readRules(file, headers);
      if (ticket === latest.current) setPending(rules);
    } catch (e) {
      if (ticket === latest.current) setError(e instanceof ProfileIssue ? e.message : "Could not open the rules file.");
    } finally {
      if (ticket === latest.current) setLoading(false);
    }
  }
  return <section className={panel + " [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Reuse rules</h2>
    <p className="text-sm">Save before changing CSVs. JSON includes field names, rule settings and any allowed values you enter.
      Load it against another CSV with matching column names. Maximum 32 KiB.</p>
    <div className="flex flex-wrap gap-2">
      <button className={csvButton} disabled={!settings.rules.length}
        onClick={() => saveReport(JSON.stringify(settings, null, 2), "validation-rules.json", "application/json")}>Save rules (JSON)</button>
      <label className={csvButton + " cursor-pointer focus-within:outline-2"}>Load rules
        <input type="file" accept=".json,application/json" className="sr-only" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void load(file);
        }} />
      </label>
    </div>
    {loading && <p role="status">Checking rules…</p>}
    {error && <p role="alert">{error}</p>}
    {pending && <div className="space-y-2">
      <p role="status">Review replacement rules · Null marker · {pending.marker || "Blanks only"}</p>
      <ul>{pending.rules.map((rule, i) => <li key={i}>{label(rule, i)}</li>)}</ul>
      <div className="flex flex-wrap gap-2">
        <button className={csvButton} onClick={() => { replace(pending); setPending(null); }}>Replace current rules</button>
        <button className={csvButton} onClick={() => setPending(null)}>Cancel import</button>
      </div>
    </div>}
  </section>;
}

function Report({ sheet }: { sheet: CsvSheet }) {
  const blank: Rule = { field: sheet.headers[0], check: "Required", value: "" };
  const [settings, setSettings] = useState<RuleSet>({ version: 1, marker: "", rules: [] });
  const { rules, marker } = settings;
  const [draft, setDraft] = useState<Rule>(blank);
  const [edit, setEdit] = useState<number | null>(null);
  const [error, setError] = useState("");
  const report = useMemo(() => validateRows(sheet, settings), [sheet, settings]);

  function reset() {
    setError("");
    setEdit(null);
    setDraft(blank);
  }
  function replace(next: RuleSet) {
    reset();
    setSettings(next);
  }
  function commit() {
    const next = [...rules];
    next[edit ?? next.length] = draft;
    const issue = ruleIssue(next, sheet.headers);
    if (issue) return setError(issue);
    replace({ ...settings, rules: next });
  }
  const key = JSON.stringify(settings);
  return <>
    <Transfer key={"transfer:" + key} settings={settings} headers={sheet.headers} replace={replace} />
    <section className={panel + " [overflow-wrap:anywhere]"}>
      <h2 className="text-xl font-bold">Validation rules · {rules.length} of {ruleLimit}</h2>
      <label className="grid gap-1">Treat as null
        <select className={csvSelect} value={marker} onChange={e => setSettings({ ...settings, marker: e.target.value })}>
          {markers.map(m => <option key={m} value={m}>{m || "Blanks only"}</option>)}
        </select>
      </label>
      <p className="text-sm">Only Required flags blanks and the exact null marker. Unique flags every copy of repeated text.</p>
      {!!rules.length && <ul className="divide-y">
        {rules.map((rule, i) => <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <span>{label(rule, i)} · {report.counts[i]} flagged</span>
          <div className="flex gap-2">
            <button className={csvButton} aria-label={"Edit R" + (i + 1)} onClick={() => {
              setDraft(rule); setEdit(i); setError("");
            }}>Edit</button>
            <button className={csvButton} aria-label={"Remove R" + (i + 1)}
              onClick={() => replace({ ...settings, rules: rules.filter((_, index) => i !== index) })}>Remove</button>
          </div>
        </li>)}
      </ul>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Field
          <select className={csvSelect} value={draft.field} onChange={e => setDraft({ ...draft, field: e.target.value })}>
            {sheet.headers.map(name => <option key={name} value={name}>{name}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Check
          <select className={csvSelect} value={draft.check}
            onChange={e => setDraft({ ...draft, check: e.target.value as Rule["check"], value: "" })}>
            {checks.map(check => <option key={check}>{check}</option>)}
          </select>
        </label>
      </div>
      {draft.check === "One of" && <label className="grid gap-1">Allowed values (one per line, exact text)
        <textarea className={csvSelect} maxLength={240} value={draft.value} onChange={e => setDraft({ ...draft, value: e.target.value })} />
      </label>}
      {["Minimum", "Maximum", "Width"].includes(draft.check) && <label className="grid gap-1">
        {draft.check === "Width" ? "Character count" : "Inclusive bound"}
        <input className={csvSelect} maxLength={240} value={draft.value} onChange={e => setDraft({ ...draft, value: e.target.value })} />
      </label>}
      <details className="text-sm">
        <summary className="cursor-pointer py-3">How values are checked</summary>
        Numbers use plain decimal notation within JavaScript precision. Padded IDs count as text.
        Integer requires whole digits with an optional minus sign. Dates use YYYY-MM-DD.
        Boolean accepts true and false in any letter case. Width counts Unicode code points.
      </details>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={csvButton} disabled={edit === null && rules.length === ruleLimit} onClick={commit}>
          {edit === null ? "Add rule" : "Update R" + (edit + 1)}
        </button>
        {edit !== null && <button className={csvButton} onClick={reset}>Cancel edit</button>}
      </div>
    </section>
    {!!rules.length && <Issues key={"issues:" + key} sheet={sheet} report={report} rules={rules} />}
  </>;
}

export default function CsvValidator() {
  return <CsvSource example={examples} report={Report} prompt="Practice scores ready. Try Unique on id and Date on date." />;
}

const Replay = dynamic(() => import("./IssueReplay"), { loading: () => <p role="status">Opening replay…</p> });

export function ReplayPanel() {
  const [opened, show] = useState(false);
  return <details className={panel} onToggle={e => { if (e.currentTarget.open) show(true); }}>
    <summary className="min-h-11 cursor-pointer py-2 text-lg font-semibold">Reproduce an issue report</summary>
    {opened && <Replay/>}
  </details>;
}
