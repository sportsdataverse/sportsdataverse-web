"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import DataTable from "@components/DataTable";
import ShotMap from "@components/platform/viz/ShotMap";
import { metricSpec } from "@lib/reportTables";
import { formInput, formReport, reportCsv, situations, windows, type Game, type Selection, type Situation } from "@lib/playerForm";
import ResultTable from "./ResultTable";

const field = "rounded-md border bg-background px-3 py-2 text-sm";
type Season = { selection: Selection; games: Game[] };

function Report({ selection, games }: Season) {
  const [size, setSize] = useState(games.length >= 5 ? 5 : 1);
  const [split, setSplit] = useState<Situation>("All");
  const options = situations(games);
  const result = formReport(selection, games, size, split);
  const latest = result?.trend.at(-1);
  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([reportCsv(selection, games, size, split)], {type: "text/csv;charset=utf-8"}));
    link.download = `${selection.league}-${selection.player}-${selection.season}-${size}g-${split}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return <section className="space-y-4">
    <h2 className="font-display text-2xl font-semibold uppercase">
      {games.at(-1)?.athlete_display_name || selection.player} · {selection.league.toUpperCase()} · {selection.season}
    </h2>
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="grid gap-1">Game window
        <select className={field} value={size} onChange={e => setSize(Number(e.target.value))}>
          {windows.map(n => <option key={n} value={n}>{n} {n === 1 ? "game" : "games"}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Appearances
        <select className={field} disabled={options.length < 2} value={split} onChange={e => setSplit(e.target.value as Situation)}>
          {options.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <Button disabled={!result} onClick={download} variant="outline">Download report CSV</Button>
    </div>
    {options.length < 2 && <p className="text-sm">Starts and bench splits need starter data for every appearance.</p>}
    {!result || !latest ? <p role="status">Too few appearances. Choose a shorter window or all appearances.</p> : <>
      <h3 className="font-semibold">Rolling {size}-game totals through {latest.Through}</h3>
      <DataTable label="Rolling player form" spec={metricSpec} rows={([ "Points", "Made", "Attempts", "FG%" ] as const).map(name => ({
        name, latest: String(latest[name] ?? "—"), series: result.trend.map(t => t[name]),
      }))} />
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <h3 className="font-semibold">Shot locations · latest {size} {size === 1 ? "game" : "games"}</h3>
          <p className="text-sm text-muted-foreground">{result.mapped} mapped shots · {latest.Attempts ?? "unknown"} box-score attempts.
            Locations require valid half-court coordinates and a recorded outcome.</p>
          {result.mapped ? <ShotMap bins={result.bins} all={result.bins} kind="FG" surface={{kind:"court", court:selection.league}} /> :
            <p>No shot locations available for this window.</p>}
        </div>
        <div className="min-w-0 space-y-2">
          <h3 className="font-semibold">Shot zones</h3>
          <p className="text-sm text-muted-foreground">Zones count mapped shots only. A blank rate means no attempts or incomplete data.</p>
          <ResultTable rows={result.zones} />
        </div>
      </div>
      <h3 className="font-semibold">Full windows · newest first</h3>
      <ResultTable rows={result.trend.slice().reverse()} />
      <p className="text-xs text-muted-foreground">SportsDataverse · ESPN player_box and shots · All season types · Did-not-play entries excluded.</p>
    </>}
  </section>;
}

export default function PlayerForm({ defaultSeason }: { defaultSeason: number }) {
  const [pending, setPending] = useState(false);
  const [message, report] = useState("");
  const [season, setSeason] = useState<Season | null>(null);

  return <>
    <form className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-5 text-sm" onSubmit={async e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      const selection = formInput.safeParse({ ...Object.fromEntries(fields), season: Number(fields.get("season")) });
      if (!selection.success) return report("Check your league, season and athlete ID.");
      report(""); setPending(true); setSeason(null);
      try {
        const response = await fetch("/api/account/form", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(selection.data),
        });
        const data = await response.json();
        if (!response.ok) return report(data.message);
        if (!data.games.length) return report("No appearances found for this player and season.");
        setSeason({ selection: selection.data, games: data.games });
      } catch { report("Could not load the report. Please try again."); }
      finally { setPending(false); }
    }}>
      <label className="grid gap-1">League<select className={field} name="league">
        <option value="nba">NBA</option><option value="wnba">WNBA</option>
        <option value="mbb">Men’s college</option><option value="wbb">Women’s college</option>
      </select></label>
      <label className="grid gap-1">Season<input className={field} type="number" name="season" min={1947} max={2100} required defaultValue={defaultSeason}/></label>
      <label className="grid gap-1">ESPN athlete ID<input className={field} name="player" inputMode="numeric" pattern="[1-9][0-9]{0,12}" required /></label>
      <Button disabled={pending} type="submit">{pending ? "Loading…" : "Load season · up to 2 calls"}</Button>
      <p className="w-full text-muted-foreground">Find the athlete_id in your league’s rosters dataset. Change windows and splits without additional calls.</p>
    </form>
    <p role="status">{message}</p>
    {season && <Report {...season} />}
  </>;
}
