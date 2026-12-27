"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import type { Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";

const labels = { nba:"NBA box scores", nba_stats:"NBA Stats box scores", mbb:"Men’s college outlook", wbb:"Women’s college outlook" };
type League = keyof typeof labels;
const field = "rounded-md border bg-background px-3 py-2 text-sm";

export default function Projections({options,season}:{options:League[]; season:number}) {
  const [league,setLeague] = useState(options[0]);
  const [busy,setBusy] = useState(false);
  const [rows,setRows] = useState<Row[]>();
  const [message,report] = useState("");
  const nba = league === "nba" || league === "nba_stats";
  function reset() { setRows(undefined); report(""); }
  return <section className="space-y-4 rounded-xl border bg-card p-5">
    <form onChange={reset} onSubmit={async e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      reset(); setBusy(true);
      try {
        const response = await fetch("/api/account/projections",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({league,season:Number(f.get("season")),game:f.get("game") ?? undefined})});
        const data = await response.json();
        if (!response.ok) return report(data.message || "Forecast unavailable.");
        setRows(data.rows);
        report(data.notice || "");
      } catch { report("Unable to load forecasts."); }
      finally { setBusy(false); }
    }}>
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-3 text-sm">
        <label className="grid gap-1">Forecast<select className={field} value={league} onChange={e=>setLeague(e.target.value as League)}>
          {options.map(k=><option key={k} value={k}>{labels[k]}</option>)}
        </select></label>
        <label className="grid gap-1">Season ending<input name="season" type="number" min="1947" max="2100" required defaultValue={season} className={field}/></label>
        {nba && <label className="grid gap-1">NBA game ID<input name="game" inputMode="numeric" required pattern="[0-9]{1,15}" className={field}/></label>}
        <Button disabled={busy}>{busy ? "Loading…" : nba ? "Compare · up to 2 calls" : "Compare · 1 call"}</Button>
      </fieldset>
    </form>
    <p className="text-sm text-muted-foreground">Empty cells indicate missing coverage. Errors require a dated forecast and a final result.</p>
    <p role="status">{message}</p>
    {rows && (rows.length ? <ResultTable rows={rows}/> : <p>No forecast covers this selection.</p>)}
  </section>;
}
