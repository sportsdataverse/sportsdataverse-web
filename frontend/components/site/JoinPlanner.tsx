"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import JoinKeys from "./JoinKeys";
import {
  categories, checkJoin, contracts, joinAudit, joinReport, operations, sampleJoin,
  type Contract, type Operation, type Plan,
} from "@lib/joinPlan";
import CsvPair, { csvButton, csvSelect, saveReport, type CsvSheets } from "./CsvPair";
import { panel } from "./PublicDataPage";
import { joinSavings, strategies } from "@lib/joinSavings";
import { csv } from "@lib/workspaceQuery";

const number = new Intl.NumberFormat("en-US");
const spec = defineTable<Omit<Plan["groups"][number], "values">>().columns(c => [
  c.text("relation", { label: "Relationship" }),
  c.int("matches", { label: "Pairs" }),
  c.int("left", { label: "Left" }), c.int("right", { label: "Right" }),
  c.int("leftRow", { label: "First left row" }), c.int("rightRow", { label: "First right row" }),
]).build();

function Coverage({ side, stats }: { side: string; stats: Plan["left"] }) {
  const share = 100 * stats.matched / stats.rows;
  const percent = share > 99.9 && share < 100 ? ">99.9" : share > 0 && share < 0.1 ? "<0.1" : share.toFixed(1);
  return <div>
    <h3 className="font-semibold">{side} file</h3>
    <p>{stats.matched} of {stats.rows} matched ({percent}%)</p>
    <p>Unmatched · {stats.unmatched} including {stats.missing.length} with incomplete keys</p>
    <p>Repeated keys · {stats.repeatedKeys}</p>
    {!!stats.missing.length && <p>Incomplete data rows · {stats.missing.slice(0, 5).join(", ")}{stats.missing.length > 5 && "…"}</p>}
  </div>;
}

function Groups({ plan }: { plan: Plan }) {
  const [filter, setFilter] = useState("All");
  const [page, setPage] = useState(0);
  const [reveal, setReveal] = useState(false);
  const rows = useMemo(() => filter === "All" ? plan.groups : plan.groups.filter(g => g.relation === filter), [filter, plan]);
  const start = 20 * page;
  const visible = rows.slice(start, start + 20);
  return <section className={panel + " [&_table]:min-w-[32rem]"}>
    <h2 className="text-xl font-bold">Inspect keys</h2>
    <p className="text-sm">Complete keys are ranked by matched pairs. Left and right counts are input rows.
      Data row 1 follows the header. Find unmatched rows with incomplete keys in the coverage summary.</p>
    <label className="grid gap-1">Relationship
      <select className={csvSelect} value={filter} onChange={e => { setFilter(e.target.value); setPage(0); }}>
        <option value="All">All ({plan.groups.length})</option>
        {categories.map(c => <option key={c} value={c}>{c} ({plan.counts[c]})</option>)}
      </select>
    </label>
    <DataTable label="Key frequencies" spec={spec} empty="No complete keys match this filter."
      rows={visible.map(({ relation, left, right, matches, leftRow, rightRow }) =>
        ({ relation, left, right, matches, leftRow, rightRow }))} />
    <div className="flex flex-wrap items-center gap-3">
      <span role="status">{rows.length ? `Keys ${start + 1}–${start + visible.length} of ${rows.length}` : "0 keys"}</span>
      <button className={csvButton} disabled={!page} onClick={() => setPage(page - 1)}>Previous</button>
      <button className={csvButton} disabled={start + visible.length >= rows.length} onClick={() => setPage(page + 1)}>Next</button>
    </div>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={reveal} onChange={e => setReveal(e.target.checked)} />Show key text here (first 60 characters per field)
    </label>
    {reveal && <ol className="divide-y text-sm [overflow-wrap:anywhere]">
      {visible.map((g, i) => <li key={i} className="py-2">Key {start + i + 1} · <code>
        {g.values.map(v => JSON.stringify(v.slice(0, 60)) + (v.length > 60 ? "…" : "")).join(" + ")}
      </code></li>)}
    </ol>}
    <button className={csvButton} disabled={!rows.length}
      onClick={() => saveReport(joinAudit(rows), "key-frequencies.csv")}>Save audit CSV</button>
    <p className="text-sm">Includes counts and source positions for all filtered keys. Key text is always excluded.</p>
  </section>;
}

const descriptions = {
  Inner: "Keep matching pairs only.", Left: "Also keep unmatched left rows.",
  Right: "Also keep unmatched right rows.", Full: "Also keep unmatched rows from either side.",
};

function Savings({ plan, check }: { plan: Plan; check: ReturnType<typeof checkJoin> }) {
  const [side, select] = useState<typeof strategies[number]>("Right");
  const { operation, cap, contract } = check;
  const result = useMemo(() => joinSavings(plan, operation, side, cap, contract), [plan, operation, side, cap, contract]);
  return <details className="space-y-3">
    <summary className="cursor-pointer py-3 font-semibold">Estimate savings from consolidating repeats</summary>
    <p>Assume one record per complete key on the chosen side, including unmatched keys.
      Incomplete keys stay separate. Check whether repeats represent distinct events before combining them.</p>
    <label className="grid gap-1">Consolidate repeats on
      <select className={csvSelect} value={side} onChange={e => select(e.target.value as typeof side)}>
        {strategies.map(s => <option key={s}>{s}</option>)}
      </select>
    </label>
    <div role="status">
      <p>{number.format(result.remaining)} projected rows · {number.format(result.saved)} fewer</p>
      <p>Input reductions · Left {result.left} · Right {result.right}</p>
      <p>{result.blocked} keys would still violate {contract} after all consolidations.</p>
      {cap !== null && <p>{result.needed === null ? "Still over budget even after all consolidations." :
        "Fewest keys to consolidate for the row budget alone · " + result.needed}</p>}
    </div>
    {result.audit.length ? <>
      <p>Largest savings first · Showing up to five complete keys by first data row.</p>
      <ol>{result.audit.slice(0,5).map((r,i) => <li key={i}>Left {r.first_left ?? "–"} · Right {r.first_right ?? "–"} ·
        {" "}{number.format(r.before)} → {number.format(r.after)} rows</li>)}</ol>
      <button className={csvButton} onClick={() => saveReport(csv(result.audit), "consolidation.csv")}>Save consolidation CSV</button>
      <p className="text-sm">All affected keys, with counts and row numbers only. No file changes.</p>
    </> : <p>No repeated complete keys on the selected side.</p>}
  </details>;
}

function Estimate({ plan }: { plan: Plan | null }) {
  const [operation, setOperation] = useState<Operation>("Left");
  const [contract, setContract] = useState<Contract>("Many to one");
  const [budget, setBudget] = useState("20000");
  if (!plan) return null;
  const check = checkJoin(plan, operation, contract, budget);
  return <section className={panel}>
    <h2 className="text-xl font-bold">Estimate output</h2>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1">Join type
        <select className={csvSelect} value={operation} onChange={e => setOperation(e.target.value as Operation)}>
          {operations.map(op => <option key={op}>{op}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Expected relationship
        <select className={csvSelect} value={contract} onChange={e => setContract(e.target.value as Contract)}>
          {contracts.map(c => <option key={c}>{c}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Row budget
        <input className={csvSelect} inputMode="numeric" maxLength={16} value={budget}
          aria-invalid={check.cap === null} onChange={e => setBudget(e.target.value)} />
      </label>
    </div>
    <div role="status" className="space-y-2">
      <p className="text-xl font-bold tabular-nums">{number.format(check.rows)} output {check.rows === 1 ? "row" : "rows"} · {operation} join</p>
      <p>{descriptions[operation]} Each key contributes left count × right count matching pairs.</p>
      {check.warnings.length ? <ul className="list-disc space-y-1 pl-5 font-medium">
        {check.warnings.map(w => <li key={w}>{w}</li>)}
      </ul> : <p className="font-semibold">Within the selected relationship and budget.</p>}
      <p className="text-sm">Uniqueness checks cover every complete key, including unmatched keys.
        Many to one requires a unique right side. One to many requires a unique left side.</p>
    </div>
    <div className="grid grid-cols-2 gap-3 border-y py-3 tabular-nums sm:grid-cols-4">
      {operations.map(op => <div key={op}>{op}<strong className="block">{number.format(plan.output[op])}</strong></div>)}
    </div>
    <h3 className="font-bold">Coverage</h3>
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      <Coverage side="Left" stats={plan.left} /><Coverage side="Right" stats={plan.right} />
    </div>
    <p>Many-to-many keys · {plan.counts["Many to many"]}</p>
    <Savings plan={plan} check={check}/>
    <button className={csvButton} disabled={!check.cap}
      onClick={() => saveReport(joinReport(plan, check), "join-plan.json", "application/json")}>Save plan (JSON)</button>
    <p className="text-sm">Includes selected column names, settings, counts and warnings. No file names or key values.</p>
  </section>;
}

function Report(sheets: CsvSheets) {
  return <JoinKeys {...sheets}>{(plan, id) => <>
    <Estimate plan={plan} />
    {plan && <Groups key={id} plan={plan} />}
  </>}</JoinKeys>;
}

export default function JoinPlanner() {
  return <CsvPair labels={["Left CSV", "Right CSV"]} sample={sampleJoin} Report={Report} />;
}
