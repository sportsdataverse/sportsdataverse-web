"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { columns, readWindow, target, watchCandidates, watchList, type Rule } from "@lib/releaseWatch";
import { releaseDigest, testReceipt, type Receipt } from "@lib/releaseDigest";
import ReleaseDigest from "@components/site/ReleaseDigest";

const field = "w-full min-w-0 min-h-11 rounded-md border bg-background p-2 text-base";
const example: Rule = {
  dataset: "nba-team-stats", season: 2025, column: "value", points: 5,
  revisions: true, quietHours: 24, paused: false,
};
const initial = [example, { ...example, season: 2026 }, { ...example, season: 2024 }];
const prior = { dataset: example.dataset, season: 2025, status: "verified", revision: "v1",
  rows: 100, filled: { value: 70 }, studies: ["Rebound comparison"] };
const recent = { ...prior, season: 2026, status: "pending", studies: [] };
const archived = { ...prior, season: 2024, studies: ["Season review"] };
const sample = [
  { at: "2026-04-20T00:00:00Z", editions: [prior, recent, archived] },
  { at: "2026-04-21T00:00:00Z", editions: [
    { ...prior, revision: "v2", filled: { value: 90 } }, { ...recent, status: "first" },
    { ...archived, status: "withdrawn", rows: 0, filled: {} },
  ] },
].map(s => JSON.stringify(s, null, 2));
const draft = (r: Rule) => ({ ...r, season: String(r.season), points: String(r.points), quietHours: String(r.quietHours) });

export default function ReleaseWatch({ verifyAction }: { verifyAction: () => Promise<boolean> }) {
  const [rules, save] = useState<Rule[]>(initial);
  const [editing, edit] = useState(draft(example));
  const [inputs, replace] = useState(sample);
  const [history, record] = useState<Receipt[]>([]);
  const [digest, show] = useState<ReturnType<typeof releaseDigest>>();
  const [busy, wait] = useState(false);
  const [checked, consent] = useState(false);
  const [message, report] = useState("");

  function invalidate() {
    show(undefined);
    consent(false);
    report("");
  }
  function apply(next: Rule[]) {
    const parsed = watchList.safeParse(next);
    if (!parsed.success) return report("Choose valid thresholds and up to 24 distinct dataset and season pairs.");
    invalidate();
    save(parsed.data);
    report("Saved " + next.length + " rules on this page.");
  }
  async function preview(issue: boolean) {
    if (busy) return;
    const pair = readWindow(inputs[0], inputs[1]);
    if (!pair) return report("Check both JSON snapshots, UTC times, column counts and distinct dataset and season pairs.");
    const summary = releaseDigest(pair.a.at, pair.b.at, watchCandidates(rules, pair), history);
    wait(true);
    report("Checking owner access…");
    const verified = await verifyAction().catch(() => false);
    wait(false);
    if (!verified) {
      invalidate();
      return report("Unable to verify the original owner and plan. Sign in again and check your allowance.");
    }
    if (issue) {
      const receipt = testReceipt(summary, checked, verified, history);
      if (!receipt) return report("Check consent, changes and earlier test receipts.");
      record([...history, receipt]);
      consent(false);
      return report("Test receipt " + (history.length + 1) + " recorded for " + receipt.window + ". Nothing sent.");
    }
    consent(false);
    show(summary);
    report(summary.items.length + " files included in this digest.");
  }
  return <section id="release-watch" className="min-w-0 scroll-mt-24 space-y-4 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]">
    <h2 className="text-xl font-semibold">Release watch</h2>
    <p>Save one rule per dataset and season on this page. Use the fictional snapshots or paste your own local summaries.
      Leaving clears the rules and test receipts. Nothing is scheduled or sent.</p>
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      <legend className="mb-2 text-lg font-semibold">Watch rules</legend>
      <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3"
        onChange={invalidate} onSubmit={e => {
          e.preventDefault();
          const next = { ...editing, season: Number(editing.season),
            points: Number(editing.points), quietHours: Number(editing.quietHours) };
          const updated = rules.find(r => target(r) === target(next));
          next.paused = updated?.paused ?? false;
          apply(updated ? rules.map(r => r === updated ? next : r) : [...rules, next]);
        }}>
        <label className="min-w-0">Dataset<select className={field} value={editing.dataset} onChange={e => {
          const dataset = e.target.value as Rule["dataset"];
          edit({ ...editing, dataset, column: columns[dataset][0] });
        }}>{Object.keys(columns).map(name => <option key={name}>{name}</option>)}</select></label>
        <label className="min-w-0">Season<input name="season" className={field} type="number" required min="1900" max="2100" value={editing.season} onChange={e => edit({ ...editing, season: e.target.value })}/></label>
        <label className="min-w-0">Named column<select name="column" className={field} value={editing.column} onChange={e => edit({ ...editing, column: e.target.value })}>
          {columns[editing.dataset].map(c => <option key={c}>{c}</option>)}
        </select></label>
        <label>Change above (percentage points)<input className={field} name="points" type="number"
          min="0" max="100" step="0.01" required value={editing.points} onChange={e => edit({ ...editing, points: e.target.value })}/></label>
        <label>Quiet interval (hours)<input className={field} name="hours" type="number"
          min="0" max="720" required value={editing.quietHours} onChange={e => edit({ ...editing, quietHours: e.target.value })}/></label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="revisions" checked={editing.revisions} onChange={e => edit({ ...editing, revisions: e.target.checked })}/>
          Also check new seasons, replacements and withdrawals</label>
        <Button type="submit">Save watch rule</Button>
      </form>
      <p>Saving replaces any rule for that dataset and season. The threshold measures the absolute change in the share
        of rows with a value. The quiet interval starts at the last receipted snapshot for each change type.</p>
      <ul className="divide-y">{rules.map(r => <li key={target(r)} className="flex flex-wrap items-center gap-2 py-2">
        <span className="flex-1 basis-64">{target(r)} · {r.column} above {r.points} pp · {r.quietHours} h
          {r.revisions ? " · Edition checks on" : " · Column only"}{r.paused && " · Paused"}</span>
        <Button type="button" variant="outline" aria-label={"Edit " + target(r)} onClick={() => { invalidate(); edit(draft(r)); }}>Edit</Button>
        <Button type="button" variant="outline" aria-label={(r.paused ? "Resume " : "Pause ") + target(r)}
          onClick={() => apply(rules.map(t => t === r ? { ...r, paused: !r.paused } : t))}>{r.paused ? "Resume" : "Pause"}</Button>
        <Button type="button" variant="outline" disabled={rules.length === 1} aria-label={"Remove " + target(r)}
          onClick={() => apply(rules.filter(t => t !== r))}>Remove</Button>
      </li>)}</ul>
      <a className="inline-flex min-h-11 items-center underline" download="watch-rules.json"
        href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(rules, null, 2))}>Export rules (JSON)</a>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Restore exported rules</summary>
        <form onSubmit={e => {
          e.preventDefault();
          try {
            const next = watchList.parse(JSON.parse(String(new FormData(e.currentTarget).get("rules"))));
            apply(next); edit(draft(next[0]));
          } catch { report("Paste a valid watch rule export. Saved rules are unchanged."); }
        }}>
          <label>Rule definitions<textarea className={field} name="rules" maxLength={20000} required/></label>
          <Button type="submit">Replace saved rules</Button>
        </form>
      </details>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Edit local snapshots (JSON)</summary>
        <p>Use one edition per dataset and season. Give the UTC capture time to the second, revision ID, row count (0–500,000),
          populated counts by column and saved study labels. Leave out private details. Use first only for the first verified
          release, verified for later editions, pending for unverified inputs, withdrawn for explicit removals or revoked to exclude inaccessible data.</p>
        <div className="grid gap-3 sm:grid-cols-2">{inputs.map((text, i) =>
          <label key={i} className="min-w-0">{i ? "Current snapshot" : "Previous snapshot"}
            <textarea className={field + " font-mono"} value={text} rows={10} maxLength={50000}
              onChange={e => { invalidate(); replace(inputs.map((v, j) => i === j ? e.target.value : v)); }}/>
          </label>)}</div>
        <Button type="button" variant="outline" onClick={() => { invalidate(); replace(sample); }}>Restore example snapshots</Button>
      </details>
      <Button type="button" onClick={() => preview(false)}>Preview saved rules</Button>
    </fieldset>
    {digest && <ReleaseDigest digest={digest} checked={checked} consent={consent} busy={busy}
      issue={() => preview(true)} issued={history.some(r => r.window === digest.window)}/>}
    <p role="status">{message}</p>
    {!!history.length && <details><summary className="cursor-pointer py-2">Test receipts ({history.length})</summary>
      <ol>{history.map(r => <li key={r.window}>{r.window} · {r.keys.length} changes</li>)}</ol>
    </details>}
  </section>;
}
