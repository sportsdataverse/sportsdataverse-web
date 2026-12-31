"use client";

import { useState } from "react";
import { checkReplay, lintManifest, orderedSteps, type Evidence } from "@lib/replayChecks";
import { exampleStudy, type StudyManifest } from "@lib/studyManifest";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";

const field = control + " min-w-0 min-h-11 max-sm:text-base";
const action = buttonVariants({ className: "min-h-11" });

function EvidenceForm({ study, verified }: { study: StudyManifest; verified: Set<string> }) {
  const steps = orderedSteps(study);
  const [e, set] = useState<Evidence>(() => ({
    hashes: new Map(study.inputs.filter(i => verified.has(i.hash)).map(i => [i.label, i.hash])),
    counts: new Map(), revisions: new Map(), measures: new Map(),
  }));
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const { results, restart, ...report } = checkReplay(study, e);
  function invalidate(next: Evidence, changed: Set<string>) {
    // Keep independent checkpoints when a dependency is rerun.
    next.counts = new Map(next.counts);
    next.measures = new Map();
    for (const step of steps) if (step.requires.some(r => changed.has(r))) {
      changed.add(step.id);
      next.counts.delete(step.id);
    }
  }
  function update(key: keyof Evidence, name: string, value: string) {
    const next = { ...e, [key]: new Map(e[key]).set(name, value) };
    if (key !== "measures") invalidate(next, new Set([name]));
    if (key === "revisions") next.counts.delete(name);
    set(next);
  }
  async function verify(label: string, file: File) {
    wait(true);
    warn("");
    try {
      if (file.size > 32 * 1024 * 1024) throw new Error();
      const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const hash = Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
      const hashes = new Map(e.hashes).set(label, hash);
      if (study.inputs.some(s => s.hash === hash)) {
        verified.add(hash);
        for (const s of study.inputs) if (s.hash === hash) hashes.set(s.label, hash);
      }
      const next = { ...e, hashes };
      invalidate(next, new Set([...hashes].filter(([id, h]) => e.hashes.get(id) !== h).map(([id]) => id)));
      set(next);
    } catch { warn("Could not verify this file. Use a file of up to 32 MiB in a secure browser."); }
    finally { wait(false); }
  }
  return <fieldset disabled={busy} className="min-w-0 space-y-4">
    <legend className="text-lg font-semibold">{study.question}</legend>
    <p>Verify sources, then run your tools separately in this order. Enter each installed revision and observed output.
      This local copy never runs imported code or updates your saved study.</p>
    {study.inputs.map((s, i) => <div key={s.label}>
      <p>{s.label} · {s.source} · {s.edition} · {results[i].reason}</p>
      {s.hash !== e.hashes.get(s.label) && <label className="grid gap-1 text-sm">Verify {s.label} (up to 32 MiB)
        <input type="file" className={field} onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void verify(s.label, file);
        }} />
      </label>}
    </div>)}
    {error && <p role="alert">{error}</p>}
    {steps.map((step, i) => <div key={step.id} className="space-y-2 border-t pt-3">
      <p><b>{i + 1}. {step.id}</b> after {step.requires.join(", ")} · {results[study.inputs.length + i].reason}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">{step.id} revision (requires {step.revision})
          <input className={field} value={e.revisions.get(step.id) ?? ""} onChange={ev => update("revisions", step.id, ev.target.value)} />
        </label>
        <label className="grid min-w-0 gap-1 text-sm">{step.id} rows (expected {step.rows})
          <input className={field} inputMode="numeric" value={e.counts.get(step.id) ?? ""} onChange={ev => update("counts", step.id, ev.target.value)} />
        </label>
      </div>
    </div>)}
    {study.measures.map((m, i) => <label className="grid min-w-0 gap-1 text-sm" key={m.name}>
      {m.name} · {m.value} ± {m.tolerance} {m.unit} · {results[study.inputs.length + steps.length + i].reason}
      <input className={field} inputMode="decimal" value={e.measures.get(m.name) ?? ""} onChange={ev => update("measures", m.name, ev.target.value)} />
    </label>)}
    <p role="status">{busy ? "Verifying input…" : restart ? "Resume at " + restart.name : "All checks match"} · {report.reproducible.length} reproducible
      {" · "}{report.changed.length} changed · {report.unresolved.length} unresolved</p>
    {!busy && <a className={textLink + " inline-flex min-h-11 items-center"} download="verification.json"
      href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(report, null, 2))}>Download verification summary (JSON)</a>}
  </fieldset>;
}

function Replay() {
  const [verified] = useState(() => new Set<string>());
  const [raw, edit] = useState(JSON.stringify(exampleStudy, null, 2));
  const [errors, warn] = useState<string[]>([]);
  const [study, show] = useState<StudyManifest>();
  function preview() {
    try {
      const value = JSON.parse(raw);
      const issues = lintManifest(value);
      warn(issues);
      if (!issues.length) show(value);
    } catch { warn(["Use a valid JSON manifest."]); }
  }
  return <>
    <p>Paste a manifest from the <a href="/data/research" className={textLink}>research planner</a>.
      The sample expects a three-byte file containing abc. Verified hashes stay available until you leave this page.</p>
    <label className="grid gap-1">Study manifest (JSON)
      <textarea className={field} rows={5} maxLength={500000} value={raw} onChange={e => {
        edit(e.target.value); warn([]); show(undefined);
      }} />
    </label>
    <button className={action} onClick={preview}>Check manifest</button>
    {!!errors.length && <ul role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}
    {study && <EvidenceForm study={study} verified={verified} />}
  </>;
}

export default function StudyReplay() {
  const [open, set] = useState(false);
  return <details className={panel + " [overflow-wrap:anywhere]"} onToggle={e => { if (e.currentTarget.open) set(true); }}>
    <summary className="cursor-pointer py-2 font-semibold">Verify a study replay</summary>
    {open && <Replay />}
  </details>;
}
