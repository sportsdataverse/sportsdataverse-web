"use client";

import { useState } from "react";
import {
  categories, fieldName, maskedRows, protectedReport, readDecisions, resolution, snapshotHash, validDecision,
  type Decision, type Scope, type Fields,
} from "@lib/driftDecisions";
import { csvButton, csvSelect, saveReport, type CsvSheets } from "./CsvPair";
import { panel } from "./PublicDataPage";

type Props = CsvSheets & Pick<Scope, "marker" | "fold" | "limit"> & { fields: Fields; sources: [Blob, Blob] };

function Review({ left, right, fields, scope }: Pick<Props, "left" | "right" | "fields"> & { scope: Scope }) {
  const [history, record] = useState<Decision[]>([]);
  const [other, compare] = useState<Decision[]>([]);
  const [selected, choose] = useState(0);
  const [category, classify] = useState<Decision["category"]>("Unresolved");
  const [reason, explain] = useState("");
  const [samples, inspect] = useState("");
  const [details, include] = useState(false);
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  const { current, reviewed, open, conflicts } = resolution(fields, history, other);
  const item = fields[selected], field = fieldName(item);
  const masked = maskedRows(item.after ? right : left, (item.after ?? item.before!).position, scope.marker, samples);

  async function compareFile(file: File) {
    wait(true);
    compare([]);
    warn("");
    try {
      if (file.size > 3000000) throw new Error();
      const result = readDecisions(await file.text(), scope, fields);
      if (typeof result === "string") warn(result);
      else if (!result.length) warn("This history contains no decisions.");
      else compare(result);
    } catch { warn("Choose a decision history under 3 MB."); }
    finally { wait(false); }
  }

  return <div className="space-y-3">
    <p className="text-sm">SHA-256 · previous {scope.previous.slice(0, 12)}… · incoming {scope.incoming.slice(0, 12)}…</p>
    <p role="status" className="font-semibold">{reviewed} reviewed · {open} open · {fields.length} flagged</p>
    <form className="space-y-3" onSubmit={e => {
      e.preventDefault();
      const decision = { at: new Date().toISOString(), field, category, reason: reason.trim() };
      if (!validDecision(decision)) return warn("Explain why this change is expected.");
      record([...history, decision]);
      explain(""); warn(""); classify("Unresolved");
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1">Flagged field
          <select className={csvSelect} value={selected} onChange={e => {
            choose(+e.target.value); classify("Unresolved"); explain(""); inspect(""); warn("");
          }}>
            {fields.map((f, i) => <option key={i} value={i}>
              {fieldName(f)} · {current.get(fieldName(f)) ?? "Open"}
            </option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">New decision
          <select className={csvSelect} value={category} onChange={e => classify(e.target.value as Decision["category"])}>
            {categories.map(c => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <p>{item.changes.join(", ")} · {current.get(field) ?? "No decision yet"}</p>
      <label className="grid min-w-0 gap-1 text-sm">Reason (required for expected changes)
        <input className={csvSelect} value={reason} maxLength={300} onChange={e => explain(e.target.value)} />
      </label>
      <button className={csvButton} disabled={history.length >= 1000}>Record field decision</button>
    </form>
    {history.length >= 1000 && <p>History full. Export before restarting.</p>}
    <details>
      <summary className="cursor-pointer py-3">Inspect a masked sample</summary>
      <label className="grid min-w-0 gap-1">{item.after ? "Incoming" : "Previous"} row numbers (up to five, comma separated)
        <input className={csvSelect} value={samples} maxLength={40} onChange={e => inspect(e.target.value)} />
      </label>
      {masked ? <ol>{masked.map(m => <li key={m.sample}>Sample {m.sample} · {m.kind}</li>)}</ol>
        : <p role="alert">Choose up to five existing rows starting at 1.</p>}
    </details>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={details} onChange={e => include(e.target.checked)} />
      Include private decision history, reasons, timestamps and snapshot hashes
    </label>
    <button className={csvButton} onClick={() => saveReport(
      JSON.stringify(details ? { version: 1, scope, history } : protectedReport(fields)),
      details ? "decision-history.json" : "flagged-fields.json", "application/json")}>
      {details ? "Save decision history (JSON)" : "Save field names and row counts (JSON)"}
    </button>
    <label className="grid min-w-0 gap-1">Compare with another decision history
      <input className={csvSelect} type="file" disabled={busy} accept=".json" onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) void compareFile(file);
      }} />
    </label>
    {error && <p role="alert">{error}</p>}
    {!!other.length && <p role="status">{conflicts.length} conflicting {conflicts.length === 1 ? "decision" : "decisions"}{conflicts.length > 0 && " · " + conflicts.join(", ")}</p>}
  </div>;
}

export default function DriftDecisions({ fields, left, right, sources, marker, fold, limit }: Props) {
  const [scope, start] = useState<Scope>();
  const [error, warn] = useState(false);
  const [busy, wait] = useState(false);
  if (!fields.length) return null;
  return <section className={panel + " [overflow-wrap:anywhere]"} aria-labelledby="decisions">
    <h2 id="decisions" className="text-xl font-bold">Review decisions</h2>
    <p>Replacing a file or changing comparison settings clears decisions. Export your history first.
      Each decision applies to one flagged field across all filters.</p>
    {scope ? <Review left={left} right={right} fields={fields} scope={scope} />
      : <button className={csvButton} disabled={busy} onClick={async () => {
        wait(true);
        try {
          const [previous, incoming] = await Promise.all(sources.map(snapshotHash));
          start({ previous, incoming, marker, fold, limit });
        } catch { warn(true); }
        finally { wait(false); }
      }}>Start a review</button>}
    {error && !scope && <p role="alert">Could not verify both files. Reopen them in a secure browser.</p>}
  </section>;
}
