"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { changeSamples, notice, previewNotice, type ChangeType, type Subscription } from "@lib/changeNotices";
import ResultTable from "./ResultTable";

export default function ChangeNotices({ source }: { source: string }) {
  const [state, set] = useState<Subscription>({
    source, selected: ["corrected-game", "new-season", "final-result"], paused: false, history: [],
  });
  const [type, choose] = useState<ChangeType>("corrected-game");
  const [failed, fail] = useState(false);
  const event = notice(source, type);
  const previous = state.history.find(item => item.event.id === event.id);
  const retry = previous?.status === "Retry pending";
  const status = state.paused ? "Subscription paused." :
    !state.selected.includes(type) ? "Select this event type to include it." :
    previous?.status === "Previewed" ? "Already previewed. A duplicate event creates no second notice." :
    retry ? "Retry pending. Clear the test failure and retry this event." : "Ready to preview.";
  function attempt() {
    const at = new Date().toISOString();
    set(current => previewNotice(current, event, at, failed, retry));
  }

  return <section className="space-y-3 border-t pt-5 text-sm">
    <h2 className="text-xl font-semibold">Dataset change subscriptions</h2>
    <p>Preview notices for <code>{source}</code>. The examples are fictional. Only published revisions and final
      results appear here. In-game plays have separate Live controls.</p>
    <fieldset className="flex flex-wrap gap-4">
      <legend className="mb-2 font-semibold">Include these changes</legend>
      {changeSamples.map(({ type, title }) => <label key={type} className="flex items-center gap-2">
        <input type="checkbox" checked={state.selected.includes(type)} onChange={e => {
          const checked = e.target.checked;
          set(current => ({ ...current, selected: checked
            ? [...current.selected, type] : current.selected.filter(key => key !== type) }));
        }}/>{title}
      </label>)}
    </fieldset>
    <div className="flex flex-wrap items-center gap-3">
      <label>Sample event <select value={type} className="rounded-md border bg-background p-2"
        onChange={e => choose(e.target.value as ChangeType)}>
        {changeSamples.map(item => <option key={item.type} value={item.type}>{item.title}</option>)}
      </select></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={failed} onChange={e => fail(e.target.checked)} />Simulate delivery failure</label>
    </div>
    <p className="break-all rounded-md bg-muted p-3">{event.title} · {event.version} · effective {event.effective}<br />
      <code>{event.id}</code></p>
    <div className="flex flex-wrap gap-3">
      <Button disabled={state.paused || !state.selected.includes(type) || previous?.status === "Previewed"} onClick={attempt}>
        {retry ? "Retry preview" : "Preview notice"}
      </Button>
      <Button variant="outline" onClick={() => set(current => ({ ...current, paused: !current.paused }))}>
        {state.paused ? "Resume subscription" : "Pause subscription"}
      </Button>
    </div>
    <p role="status">{status}</p>
    {state.history.length > 0 && <>
      <h3 className="font-semibold">Preview delivery history</h3>
      <ResultTable rows={state.history.map(({ event, status, attempts, at }) => ({
        Change: event.title, Version: event.version, Effective: event.effective, Status: status, Attempts: attempts,
        "Last attempt (UTC)": at, "Event ID": event.id,
      }))} />
    </>}
  </section>;
}
