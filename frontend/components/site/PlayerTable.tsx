"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { metricNames, statView, viewPath, type StatView } from "@lib/statTables";
import type { Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";

const field = "rounded-md border bg-background px-3 py-2 text-sm";
export default function PlayerTable({initial, defaultSeason}: {initial: StatView | null; defaultSeason: number}) {
  const [result, setResult] = useState<{rows: Row[]; view:StatView} | null>(null);
  const [pending, setPending] = useState(false);
  const [message, report] = useState("");
  return <section id="player-table" className="space-y-4 rounded-xl border bg-card p-5">
    <h2 className="font-display text-2xl font-semibold uppercase">Player stat table</h2>
    <p className="text-sm text-muted-foreground">Regular season totals and rates per 36 minutes. A shared link restores your settings. Build the table to fetch current data.</p>
    <form className="space-y-4" onSubmit={async e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const parsed = statView.safeParse({...Object.fromEntries(f),season:Number(f.get("season")),minutes:Number(f.get("minutes")),columns:f.getAll("columns")});
      if (!parsed.success) return report("Check your selections.");
      report(""); setResult(null); setPending(true);
      try {
        const response = await fetch("/api/account/stat-table",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(parsed.data)});
        const data = await response.json();
        if (!response.ok) return report(data.message || "Table unavailable.");
        setResult({rows:data.rows,view:parsed.data});
      } catch { report("Could not load the table. Try again."); }
      finally { setPending(false); }
    }}>
      <div className="flex flex-wrap gap-3 text-sm">
        <label className="grid gap-1">League<select className={field} name="league" defaultValue={initial?.league}><option value="nba">NBA</option><option value="wnba">WNBA</option></select></label>
        <label className="grid gap-1">Season<input required type="number" className={field} min={1947} max={2100} name="season" defaultValue={initial?.season ?? defaultSeason}/></label>
        <label className="grid gap-1">Minimum minutes<input required className={field} type="number" min={0} max={10000} name="minutes" defaultValue={initial?.minutes ?? 500}/></label>
        <label className="grid gap-1">Rank by<select name="rank" className={field} defaultValue={initial?.rank ?? "pts_per36"}>
          {Object.entries(metricNames).map(([k,label]) => <option key={k} value={k}>{label}</option>)}
        </select></label>
      </div>
      <fieldset className="flex flex-wrap gap-3 text-sm"><legend className="mb-2">Additional columns</legend>
        {Object.entries(metricNames).map(([k,label]) => <label key={k}>
          <input type="checkbox" name="columns" value={k} defaultChecked={(initial?.columns ?? ["pts","reb","ast"] as string[]).includes(k)}/> {label}
        </label>)}
      </fieldset>
      <Button type="submit" disabled={pending}>{pending ? "Loading…" : "Build table · up to 2 calls"}</Button>
    </form>
    <p className="text-sm" role="status">{message}</p>
    {result && <div className="space-y-3">
      <h3 className="font-semibold">{result.view.league.toUpperCase()} · {result.view.season} · {metricNames[result.view.rank]}</h3>
      <p className="text-sm">{result.rows.length} players with at least {result.view.minutes} minutes and a reported value. Percentile is the percentage at or below that player’s value. Ties share a rank.</p>
      <ResultTable rows={result.rows} leaderboard />
      <a className="text-sm underline" href={viewPath(result.view)}>Reopen this view</a>
      <Button className="ml-3" variant="outline" onClick={async () => {
        try { await navigator.clipboard.writeText(location.origin + viewPath(result.view)); report("View link copied."); }
        catch { report("Copy the link from Reopen this view."); }
      }}>Copy view link</Button>
    </div>}
  </section>;
}
