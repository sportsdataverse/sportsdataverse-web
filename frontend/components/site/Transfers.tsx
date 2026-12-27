"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import type { Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";

type League = "mbb" | "wbb";
type Result = { rows: Row[]; version?: string; more?: boolean };
const field = "rounded-md border bg-background px-3 py-2 text-sm";

export default function Transfers({ year, fit }: {year: number; fit: Record<League, boolean>}) {
  const [league, setLeague] = useState<League>("mbb");
  const [view, setView] = useState("portal");
  const [season, setSeason] = useState(String(year));
  const [result, setResult] = useState<Result>();
  const [selected, select] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, report] = useState("");
  function reset() { setResult(undefined); select([]); report(""); }
  const impact = view === "impact";
  return <section className="space-y-4 rounded-xl border bg-card p-5">
    <form onSubmit={async e => {
      e.preventDefault();
      reset(); setBusy(true);
      try {
        const r = await fetch("/api/account/transfers", {method:"POST", headers:{"Content-Type":"application/json"},
          body:JSON.stringify({league, view, season:Number(season)})});
        const body = await r.json();
        if (!r.ok) return report(body.message || "Report unavailable.");
        setResult(body);
      } catch { report("Unable to load transfer data."); }
      finally { setBusy(false); }
    }}>
      <fieldset disabled={busy} className="flex flex-wrap items-end gap-3 text-sm">
        <label className="grid gap-1">League<select className={field} value={league} onChange={e => {
          reset(); setView("portal"); setLeague(e.target.value as League);
        }}><option value="mbb">Men’s college</option><option value="wbb">Women’s college</option></select></label>
        <label className="grid gap-1">View<select className={field} value={view} onChange={e => {reset(); setView(e.target.value);}}>
          <option value="portal">Portal entries</option>
          <option value="impact" disabled={!fit[league]}>Destination comparison</option>
        </select></label>
        <label className="grid gap-1">{impact ? "Season ending" : "Spring window"}<input type="number" min="2006" max="2100"
          required className={field} value={season} onChange={e => {reset(); setSeason(e.target.value);}} /></label>
        <Button disabled={busy}>{busy ? "Loading…" : "Load report · 1 call"}</Button>
      </fieldset>
    </form>
    <p className="text-sm text-muted-foreground">{impact ?
      "The model uses previous adjusted margin and net transfer talent. Changes are in points per 100 possessions and describe the whole team. Only players with minutes count." :
      "Each provider reports moves separately. Spring transfers typically play in the season ending the following year."}</p>
    {!fit[league] && <p className="text-sm">Destination comparisons require Developer, model permission and an approved release for this league.</p>}
    <p role="status">{message}</p>
    {result && <>
      <h2 className="font-semibold">{league.toUpperCase()} · {season} · {result.version ? "Model " + result.version : "Portal entries"}</h2>
      {impact && league === "wbb" && <p>Women’s estimates have a shorter validation history. Interpret small differences cautiously.</p>}
      {impact && result.rows.length > 0 && <label className="grid gap-2 text-sm">Compare team IDs (select up to four, clear to see all)
        <select multiple className={field} value={selected} onChange={e =>
          select(Array.from(e.target.selectedOptions, o => o.value).slice(0,4))}>
          {result.rows.map(r => <option key={String(r["Team ID"])}>{String(r["Team ID"])}</option>)}
        </select>
      </label>}
      {result.more && <p>Showing the first {result.rows.length} entries. Narrow the query in the workspace for more.</p>}
      <ResultTable rows={selected.length ? result.rows.filter(r => selected.includes(String(r["Team ID"]))) : result.rows} />
    </>}
  </section>;
}
