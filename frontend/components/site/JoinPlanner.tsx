"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { markers } from "@lib/csvProfile";
import {
  categories, checkJoin, contracts, joinAudit, joinReport, operations, planJoin, sampleJoin,
  type Contract, type Operation, type Plan,
} from "@lib/joinPlan";
import CsvPair, { csvButton, csvSelect, KeySelect, saveReport, type CsvSheets } from "./CsvPair";
import { panel } from "./PublicDataPage";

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
    <button className={csvButton} disabled={!check.cap}
      onClick={() => saveReport(joinReport(plan, check), "join-plan.json", "application/json")}>Save plan (JSON)</button>
    <p className="text-sm">Includes selected column names, settings, counts and warnings. No file names or key values.</p>
  </section>;
}

function Report({ left, right }: CsvSheets) {
  const [a, setA] = useState(0);
  const [b, setB] = useState(0);
  const [c, setC] = useState(1);
  const [d, setD] = useState(1);
  const [composite, setComposite] = useState(false);
  const [marker, setMarker] = useState("");
  const plan = useMemo(() => {
    if (composite && (a === c || b === d)) return null;
    return planJoin(left, right, composite ? [a, c] : [a], composite ? [b, d] : [b], marker);
  }, [left, right, a, b, c, d, composite, marker]);
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Map the keys</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <KeySelect label="Left key" headers={left.headers} index={a} onSelect={setA} />
        <KeySelect label="Right key" headers={right.headers} index={b} onSelect={setB} />
      </div>
      {left.headers.length > 1 && right.headers.length > 1 && <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={composite} onChange={e => setComposite(e.target.checked)} />
        Match a second field too
      </label>}
      {composite && <div className="grid gap-3 sm:grid-cols-2">
        <KeySelect label="Second left key" headers={left.headers} index={c} onSelect={setC} />
        <KeySelect label="Second right key" headers={right.headers} index={d} onSelect={setD} />
      </div>}
      <label className="grid gap-1">Treat as null
        <select className={csvSelect} value={marker} onChange={e => setMarker(e.target.value)}>
          {markers.map(m => <option key={m} value={m}>{m || "No marker"}</option>)}
        </select>
      </label>
      <p className="text-sm">Match exact text, including spaces, case and leading zeros. Blank, whitespace-only or marked
        cells make the entire key incomplete and never match. Apply these rules when joining in your own tool.</p>
      {!plan && <p role="alert">Choose two different fields on each side.</p>}
    </section>
    <Estimate plan={plan} />
    {plan && <Groups key={[a, b, c, d, composite, marker].join(":")} plan={plan} />}
  </>;
}

export default function JoinPlanner() {
  return <CsvPair labels={["Left CSV", "Right CSV"]} sample={sampleJoin} Report={Report} />;
}
