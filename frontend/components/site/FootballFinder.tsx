"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import DataTable from "@components/DataTable";
import { resultTable } from "@lib/resultTable";
import { availableSources, finderPath, finderView, sourceKey, type FinderView } from "@lib/footballFinder";
import type { Row } from "@lib/workspaceQuery";

const field = "rounded-md border bg-background p-2 text-sm";
const pageSize = 25;

function Results({ rows, view }: { rows: Row[]; view: FinderView }) {
  const [page, setPage] = useState(0);
  const start = page * pageSize;
  const model = resultTable(rows.slice(start, start + pageSize));
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>{rows.length} matches · {view.season} · {view.order} {view.direction === "desc" ? "↓" : "↑"}</strong>
      <a className="underline" href={finderPath(view)}>Link to this search</a>
    </div>
    {model ? <DataTable label="Football performances" {...model} /> : <p>No qualifying performances.</p>}
    {rows.length > pageSize && <div className="flex items-center justify-end gap-3 text-sm">
      <Button variant="outline" disabled={!page} onClick={() => setPage(page - 1)}>Previous</Button>
      Page {page + 1} of {Math.ceil(rows.length / pageSize)}
      <Button variant="outline" disabled={start + pageSize >= rows.length} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
  </div>;
}

export default function FootballFinder({ initial, season }: { initial: FinderView | null; season: string }) {
  const [league, setLeague] = useState<FinderView["league"]>(initial?.league ?? "cfb");
  const [tables, setTables] = useState<string[]>([]);
  const [key, setKey] = useState("");
  const [pending, setPending] = useState(false);
  const [message, report] = useState(initial ? "Check availability to restore the shared search." : "");
  const [result, show] = useState<{ rows: Row[]; view: FinderView } | null>(null);
  const choices = availableSources(league, tables);
  const source = choices.find(s => sourceKey(s) === key);
  const preset = initial?.league === league && initial.source === key ? initial : null;

  async function load(view?: FinderView) {
    report(""); show(null); setPending(true);
    try {
      const response = await fetch(view ? "/api/account/finders" : "/api/account/workspace", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(view ?? { action: "catalog", league }),
      });
      const data = await response.json();
      if (!response.ok) return report(data.message || "Search unavailable.");
      if (view) return show({ view, rows: data.rows });
      setTables(data.tables);
      const options = availableSources(league, data.tables);
      const match = options.find(s => initial?.league === league && initial.source === sourceKey(s));
      if (!options.length) report("No football finders are available for this league.");
      else if (initial?.league === league && !match) report("The shared search is unavailable. Choose another source.");
      setKey(match ? sourceKey(match) : "");
    } catch {
      report("Could not load football data. Please try again.");
    } finally { setPending(false); }
  }

  return <section className="space-y-4 rounded-xl border bg-card p-5">
    <div className="flex flex-wrap items-end gap-3 text-sm">
      <label className="grid gap-1">League
        <select disabled={pending} className={field} value={league} onChange={e => {
          setLeague(e.target.value === "nfl" ? "nfl" : "cfb"); setTables([]); setKey(""); show(null); report("");
        }}><option value="cfb">College football</option><option value="nfl">NFL</option></select>
      </label>
      <Button disabled={pending} onClick={() => load()}>Check availability · 1 call</Button>
      {choices.length > 0 && <label className="grid gap-1">Search
        <select className={field} disabled={pending} value={key} onChange={e => {
          setKey(e.target.value); show(null); report("");
        }}>
          <option value="">Choose a search</option>
          {choices.map(s => <option key={sourceKey(s)} value={sourceKey(s)}>{s.label}</option>)}
        </select>
      </label>}
    </div>
    {source && <form key={key} onChange={() => { show(null); report(""); }} onSubmit={e => {
      e.preventDefault();
      const parsed = finderView.safeParse({ league, source: key, ...Object.fromEntries(new FormData(e.currentTarget)) });
      if (parsed.success) void load(parsed.data);
      else report("Check the season, minimum and ID. Use plain decimal numbers.");
    }}>
      <fieldset disabled={pending} className="flex flex-wrap items-end gap-3 text-sm">
        <label className="grid gap-1">Season<input className={field} name="season" type="number" required min={1869} max={2100} defaultValue={preset?.season ?? season}/></label>
        <label className="grid gap-1">{source.filter.startsWith("coach") ? "Exact coach name" : source.filter === "athlete_id" ? "Player ID" : "Team ID"}
          <input className={field} name="value" placeholder="Any" defaultValue={preset?.value} maxLength={90}/>
        </label>
        <label className="grid gap-1">Qualify by<select name="qualify" className={field} defaultValue={preset?.qualify}>
          {source.stats.map(k => <option key={k}>{k}</option>)}
        </select></label>
        <label className="grid gap-1">Minimum<input name="minimum" className={field + " w-28"} type="number" step="any" placeholder="Any" defaultValue={preset?.minimum}/></label>
        <label className="grid gap-1">Rank by<select name="order" className={field} defaultValue={preset?.order}>
          {source.stats.map(k => <option key={k}>{k}</option>)}
        </select></label>
        <label className="grid gap-1">Order<select className={field} name="direction" defaultValue={preset?.direction}>
          <option value="desc">Highest first</option><option value="asc">Lowest first</option>
        </select></label>
        <Button type="submit">Find performances · 1 call</Button>
      </fieldset>
      <p className="mt-3 text-sm text-muted-foreground">
        {league}.{source.table} · Rows missing the ranking statistic are excluded. Page changes use no calls.
      </p>
    </form>}
    <p role="status" className="text-sm">{pending ? "Loading…" : message}</p>
    {result && <Results {...result} />}
  </section>;
}
