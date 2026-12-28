"use client";

import { useEffect, useState } from "react";
import { Button } from "@components/ui/button";
import { newsletterCopy, template, type Draft, type Snapshot } from "@lib/newsletterBlock";

type Preview = { action: "previewBlock"; id: string; match: string; equals: string; column: string };
type Props = { id: string; revision: string; disabled: boolean; preview: (input: Preview) => Promise<Snapshot> };
const field = "min-w-0 rounded-md border bg-background p-2";

export default function NewsletterBlock({ id, revision, disabled, preview }: Props) {
  const [draft, edit] = useState<Draft>({ id, before: "", after: "", match: "", equals: "", column: "" });
  const [previous, set] = useState<{ revision: string; snap: Snapshot; copy: ReturnType<typeof newsletterCopy> } | null>(null);
  const [message, notify] = useState("");
  const [waiting, wait] = useState(false);

  useEffect(() => {
    if (!previous) return;
    function invalidate() {
      set(null);
      notify("Stale result. Refresh before using this block.");
    }
    const until = previous.snap.expires;
    const timer = setTimeout(invalidate, Math.max(0, until - Date.now()));
    const check = () => { if (Date.now() >= until) invalidate(); };
    document.addEventListener("visibilitychange", check);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", check); };
  }, [previous]);

  const current = previous?.revision === revision && !waiting && !disabled ? previous : null;
  const copy = current?.copy;
  function update(change: Partial<Draft>) {
    edit({ ...draft, ...change });
    set(null);
    notify("");
  }
  async function refresh(approve: boolean) {
    const valid = template.safeParse(draft);
    if (!valid.success) return notify("Use lowercase column names and an exact row identifier.");
    const { match, equals, column } = valid.data;
    wait(true);
    notify("");
    try {
      // Editor text and saved template never cross the network.
      const snap = await preview({ action: "previewBlock", id, match, equals, column });
      if (snap.expires <= Date.now()) throw Error("expired");
      const reviewed = approve && !!current && current.snap.asOf === snap.asOf &&
        current.snap.value === snap.value && current.snap.source === snap.source;
      set({ revision, snap, copy: newsletterCopy(draft, snap, reviewed, Date.now()) });
      if (approve && !reviewed) notify("The result changed. Review the new preview.");
    } catch {
      set(null);
      notify("Stale or unavailable result. Check the schedule, access and unique row match.");
    } finally { wait(false); }
  }
  return <details className="rounded-lg border p-3">
    <summary className="cursor-pointer font-semibold">Newsletter block · Developer preview</summary>
    <fieldset disabled={waiting || disabled} className="mt-4 grid min-w-0 gap-3">
      <p>Choose a stable row key and a numeric column. The private result expires after 24 hours. Review the source and publication rights before use. This tool sends no email.</p>
      <div className="grid min-w-0 gap-2 sm:grid-cols-3">
        {(["match", "equals", "column"] as const).map((k, i) =>
          <label key={k} className="grid min-w-0 gap-1">{["Key column", "Exact value", "Statistic column"][i]}
            <input className={field} maxLength={k === "equals" ? 120 : 63} value={draft[k]}
              onChange={e => update({ [k]: e.target.value })} />
          </label>)}
      </div>
      {(["before", "after"] as const).map(k => <label key={k} className="grid min-w-0 gap-1">
        Text {k} statistic
        <textarea maxLength={1000} className={field} value={draft[k]} onChange={e => update({ [k]: e.target.value })} />
      </label>)}
      <div><Button type="button" variant="outline" onClick={() => refresh(false)}>Refresh preview</Button></div>
      <p role="status">{waiting ? "Verifying…" : previous && previous.revision !== revision ? "Schedule changed. Refresh this stale preview." : message}</p>
      {current && <div className="grid min-w-0 gap-2 break-words">
        <p className="whitespace-pre-wrap">{draft.before}<strong>{current.snap.value}</strong>{draft.after}</p>
        <p>{current.snap.source} · Report run {current.snap.asOf}</p>
        {!copy && <div><Button type="button" onClick={() => refresh(true)}>I reviewed this block</Button></div>}
        {copy && <>
          <label className="grid gap-1">Plain text and chart fallback<textarea className={field} readOnly value={copy.plain} /></label>
          <label className="grid gap-1">HTML<textarea className={field} readOnly value={copy.html} /></label>
          <a download="newsletter-template.json" className="underline"
            href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(draft))}>Save private template without results</a>
        </>}
      </div>}
      <details>
        <summary className="cursor-pointer">Reuse a template for this query</summary>
        <textarea aria-label="Template JSON" className={field + " my-2 w-full"} maxLength={16000} />
        <Button type="button" variant="outline" onClick={e => {
          try {
            const saved = template.parse(JSON.parse(e.currentTarget.closest("details")?.querySelector("textarea")?.value ?? ""));
            if (saved.id !== id) throw Error("Wrong query");
            update(saved);
          } catch { notify("Use a template saved for this query."); }
        }}>Load template</Button>
      </details>
    </fieldset>
  </details>;
}
