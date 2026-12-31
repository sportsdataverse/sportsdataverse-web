"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { auditCalendar, bounds, gapCsv, issueCsv, recoveryPlan, repairCsv, repairOrders, repairScopes, schedules, type Calendar } from "@lib/csvGaps";
import { csvButton, csvSelect, KeySelect, saveReport, type CsvSheet } from "./CsvPair";
import CsvSource from "./CsvSource";
import { panel } from "./PublicDataPage";

const practice = "date,team,score\n2024-02-28,Bay,91\n2024-03-01,Bay,99\n2024-02-29,Grove,78\n2024-03-01,Grove,94\n2024-03-01,Grove,95\n2024-02-30,Bay,73";
const spec = defineTable<{ id: number; first: string; last: string; missing: number }>().columns(c => [
  c.int("id", { label: "Group" }), c.text("first", { label: "First missing" }),
  c.text("last", { label: "Last missing" }), c.int("missing", { label: "Dates" }),
]).build();

type Valid = Extract<ReturnType<typeof auditCalendar>, { total: number }>;

const repairSpec = defineTable<ReturnType<typeof recoveryPlan>["rows"][number]>().columns(c => [
  c.text("date", { label: "Recover date" }), c.int("missing", { label: "Missing groups" }),
  c.int("covered", { label: "Present groups" }), c.int("remaining", { label: "Gaps left" }),
  c.text("groups", { label: "Missing IDs" }),
]).build();

function Recovery({ report }: { report: Valid }) {
  const [scope, narrow] = useState<typeof repairScopes[number]>("Any gaps");
  const [order, sort] = useState<typeof repairOrders[number]>("Most groups");
  const [budget, limit] = useState(5);
  const plan = useMemo(() => recoveryPlan(report.byDate, report.summary.length, scope, order, budget), [report, scope, order, budget]);
  return <section className={panel}>
    <h2 className="text-xl font-bold">Plan a recovery across all groups</h2>
    <p>{plan.allMissing} scheduled {plan.allMissing === 1 ? "date" : "dates"} missing everywhere. Each gap is one missing group on one expected date.
      Estimate the effect of restoring every missing group on each chosen date. This does not change the file.</p>
    <div className="grid min-w-0 gap-2 sm:grid-cols-3">
      <label className="grid min-w-0 gap-1">Date coverage
        <select className={csvSelect} value={scope} onChange={e => narrow(e.target.value as typeof scope)}>
          {repairScopes.map(x => <option key={x}>{x}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Recovery order
        <select className={csvSelect} value={order} onChange={e => sort(e.target.value as typeof order)}>
          {repairOrders.map(x => <option key={x}>{x}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Date budget
        <select className={csvSelect} value={budget} onChange={e => limit(Number(e.target.value))}>
          {[1, 3, 5, 10, 30, 3660].map(x => <option key={x} value={x}>{x === 3660 ? "All" : x}</option>)}
        </select>
      </label>
    </div>
    <p role="status">{plan.rows.length} of {plan.matches} dates planned · {plan.recovered} {plan.recovered === 1 ? "gap" : "gaps"} recovered · {report.covered + plan.recovered} of {report.total} slots after recovery</p>
    <DataTable spec={repairSpec} rows={plan.rows.slice(0, 15)} label="Recovery plan" empty="No missing dates match."/>
    {!!plan.rows.length && <>
      <p className="text-sm">First 15 planned dates shown. Export includes the whole plan with group numbers only.
        Ties go to earlier dates. Gaps left includes all dates outside the plan.</p>
      <button className={csvButton} onClick={() => saveReport(repairCsv(plan.rows), "recovery-plan.csv")}>Save recovery plan (CSV)</button>
    </>}
  </section>;
}

function Results({ report, schedule }: { report: Valid; schedule: Calendar["schedule"] }) {
  const [id, select] = useState(0);
  const [page, jump] = useState(0);
  const [show, reveal] = useState(false);
  const group = report.summary.find(g => g.id === id);
  const gaps = group ? report.gaps.filter(g => g.id === id) : report.gaps;
  const start = page * 15;
  const covered = group?.covered ?? report.covered;
  const expected = group ? group.covered + group.missing : report.total;
  const longest = group?.longest ?? Math.max(...report.summary.map(g => g.longest));
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Missing ranges</h2>
      <label className="grid min-w-0 gap-1">Show group
        <select className={csvSelect} value={id} onChange={e => { select(Number(e.target.value)); jump(0); }}>
          <option value={0}>All groups ({report.summary.length})</option>
          {report.summary.map(g => <option key={g.id} value={g.id}>
            {g.id} · {JSON.stringify(g.name.slice(0, 70))}{g.name.length > 70 ? "…" : ""} · {g.missing} missing
          </option>)}
        </select>
      </label>
      <p role="status" className="font-semibold">{covered} of {expected} expected dates covered · {expected - covered} missing</p>
      <p>Longest gap within one group · {longest} scheduled dates</p>
      <DataTable spec={spec} label="Dates to recover" rows={gaps.slice(start, start + 15)} empty="All expected dates are present."/>
      {gaps.length > 15 && <div className="flex flex-wrap items-center gap-3">
        <button className={csvButton} disabled={!page} onClick={() => jump(page - 1)}>Previous</button>
        <span>{start + 1}–{Math.min(start + 15, gaps.length)} of {gaps.length} ranges</span>
        <button className={csvButton} disabled={start + 15 >= gaps.length} onClick={() => jump(page + 1)}>Next</button>
      </div>}
      <button className={csvButton} disabled={!gaps.length}
        onClick={() => saveReport(gapCsv(gaps, schedule), "missing-dates.csv")}>Save ranges (CSV)</button>
      <p className="text-sm">Includes every page for the selected groups. Group numbers follow first appearance in this file.
        A range skips days outside the selected schedule.</p>
    </section>
    <Recovery report={report}/>
    <section className={panel}>
      <h2 className="text-xl font-bold">Excluded rows · whole file</h2>
      <p>{report.issues.length} excluded. A date counts once per group. Repeated dates can be valid if multiple games took place.</p>
      {report.issues.length > 0 && <>
        <button className={csvButton} aria-expanded={show} onClick={() => reveal(!show)}>{show ? "Hide" : "Review"} excluded rows</button>
        {show && <ul>{report.issues.slice(0, 20).map(i => <li key={i.row}>Row {i.row} · {i.reason}</li>)}</ul>}
        <button className={csvButton} onClick={() => saveReport(issueCsv(report.issues), "excluded-dates.csv")}>Save exclusions (CSV)</button>
        <p className="text-sm">Preview shows up to 20 rows. Download includes all exclusions. Row 1 is the first record after the header.
          Neither download includes source labels or raw cell values.</p>
      </>}
    </section>
  </>;
}

function Inspect({ sheet }: { sheet: CsvSheet }) {
  const [settings, update] = useState<Calendar>(() => {
    const date = Math.max(0, sheet.headers.findIndex(h => /date/i.test(h)));
    return { date, group: -1, schedule: "Daily", ...bounds(sheet, date) };
  });
  const report = useMemo(() => auditCalendar(sheet, settings), [sheet, settings]);
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Expected deliveries</h2>
      <p className="text-sm">Use YYYY-MM-DD dates. Start and end include both boundaries. Change the observed range to check for missing dates at either end.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <KeySelect label="Date column" headers={sheet.headers} index={settings.date}
          onSelect={date => update({ ...settings, date, ...bounds(sheet, date) })}/>
        <label className="grid min-w-0 gap-1">Group column
          <select className={csvSelect} value={settings.group} onChange={e => update({ ...settings, group: Number(e.target.value) })}>
            <option value={-1}>One calendar</option>
            {sheet.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
          </select>
        </label>
        {(["start", "end"] as const).map(k => <label key={k} className="grid min-w-0 gap-1">{k === "start" ? "Start" : "End"}
          <input type="date" className={csvSelect} value={settings[k]} onChange={e => update({ ...settings, [k]: e.target.value })}/>
        </label>)}
        <label className="grid min-w-0 gap-1">Schedule
          <select className={csvSelect} value={settings.schedule} onChange={e => update({ ...settings, schedule: schedules[e.target.selectedIndex] })}>
            {schedules.map(s => <option key={s}>{s}</option>)}
          </select>
        </label>
        <button className={csvButton + " self-end"} onClick={() => update({ ...settings, ...bounds(sheet, settings.date) })}>Use observed dates</button>
      </div>
      <p className="text-sm">Weekly starts on the start date. Weekdays means Monday to Friday, including holidays.
        Each nonblank group in the file uses the same range. Spaces and case matter. Up to 200 groups and 3,660 days.</p>
    </section>
    {"error" in report ? <p role="alert">{report.error}</p> :
      <Results key={JSON.stringify(settings)} report={report} schedule={settings.schedule}/>}
  </>;
}

export default function CalendarAudit() {
  return <CsvSource prompt="Practice scores loaded. Group by team to find two missing dates." example={practice} report={Inspect}/>;
}
