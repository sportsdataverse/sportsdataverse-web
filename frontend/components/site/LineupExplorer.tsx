"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import ResultTable from "./ResultTable";
import { availableLineups, byGame, isSplit, lineupSources, lineupView, type LineupSource, type LineupView } from "@lib/lineups";
import type { Row } from "@lib/workspaceQuery";

const field = "rounded-md border bg-background p-2 text-sm";
const tokens = (value: FormDataEntryValue | null) =>
  String(value ?? "").split("\n").map(s => s.trim()).filter(Boolean);

export default function LineupExplorer({ season }: { season: string }) {
  const [league, setLeague] = useState<LineupView["league"]>("mbb");
  const [sources, setSources] = useState<LineupSource[]>([]);
  const [table, setTable] = useState<LineupSource | "">("");
  const [pending, setPending] = useState(false);
  const [message, report] = useState("");
  const [rows, show] = useState<Row[] | null>(null);
  const stint = table === "ncaa_lineups";
  const comparison = table && isSplit(table);

  async function load(query?: LineupView) {
    show(null); report(""); setPending(true);
    try {
      const response = await fetch(query ? "/api/account/lineups" : "/api/account/workspace", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(query ?? { action: "catalog", league }),
      });
      const data = await response.json();
      if (!response.ok) return report(data.message || "Lineups unavailable.");
      if (query) return show(data.rows);
      const options = availableLineups(data.tables);
      setSources(options); setTable(options[0] ?? "");
      if (!options.length) report("No lineup datasets are available for this league.");
    } catch {
      report("Could not load lineup data. Please try again.");
    } finally { setPending(false); }
  }

  return <section className="space-y-4 rounded-xl border bg-card p-5 text-sm">
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1">League
        <select disabled={pending} className={field} value={league} onChange={e => {
          setLeague(e.target.value === "wbb" ? "wbb" : "mbb"); setSources([]); setTable(""); show(null); report("");
        }}><option value="mbb">Men’s college basketball</option><option value="wbb">Women’s college basketball</option></select>
      </label>
      <Button disabled={pending} onClick={() => load()}>Check availability · 1 call</Button>
      {sources.length > 0 && <label className="grid gap-1">Compare
        <select disabled={pending} className={field} value={table} onChange={e => {
          setTable(e.target.value as LineupSource); show(null); report("");
        }}>
          {sources.map(t => <option key={t} value={t}>{lineupSources[t]}</option>)}
        </select>
      </label>}
    </div>
    {table && <form key={table} onChange={() => { show(null); report(""); }} onSubmit={e => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      const query = lineupView.safeParse({ league, table, ...Object.fromEntries(form),
        with: tokens(form.get("with")), without: tokens(form.get("without")) });
      if (query.success) void load(query.data);
      else report("Check team IDs and player choices. Use distinct players and keep the two lists separate.");
    }}>
      <fieldset className="space-y-4" disabled={pending}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1">Season<input name="season" required className={field} type="number" min={1900} max={2100} defaultValue={season}/></label>
          <label className="grid gap-1">{stint ? "Exact team name" : "Team ID"}<input className={field} name="team" required maxLength={100}/></label>
          {(stint || byGame(table)) && <label className="grid gap-1">{stint ? "Exact opponent name" : "Opponent ID"}
            <input className={field} name="opponent" maxLength={100} placeholder="Any"/>
          </label>}
          {byGame(table) && <label className="grid gap-1">Game ID<input className={field} name="game" placeholder="Any" maxLength={100}/></label>}
          {stint && <>
            <label className="grid gap-1">Date<input className={field} type="date" name="date"/></label>
            <label className="grid gap-1">Score at stint start<select className={field} name="score">
              <option value="">Any margin</option><option value="leading">Leading</option>
              <option value="tied">Tied</option><option value="trailing">Trailing</option>
            </select></label>
          </>}
        </div>
        <div className="flex flex-wrap items-start gap-3">
          <label className="grid gap-1">{comparison ? table === "player_wowy" ? "Two player IDs" : "Player ID" : "With these players"}
            <textarea name="with" rows={comparison ? 2 : 3} required={!!comparison} className={field} placeholder={stint ? "One name per line" : "One ID per line"}/>
          </label>
          {!comparison && <label className="grid gap-1">Without these players
            <textarea name="without" rows={3} className={field} placeholder={stint ? "One name per line" : "One ID per line"}/>
          </label>}
        </div>
        <p className="text-muted-foreground">{league}.{table} · {stint
          ? "Each row is one stint. Scores and possessions come from the NCAA lineup feed."
          : "The source reports possessions, points and efficiency ratings per 100 possessions. Missing ratings stay blank."}</p>
        <Button type="submit">Compare · 1 call</Button>
      </fieldset>
    </form>}
    <p role="status">{pending ? "Loading…" : message}</p>
    {rows && <>
      <strong>{rows.length} matching rows</strong>
      <ResultTable rows={rows} />
    </>}
  </section>;
}
