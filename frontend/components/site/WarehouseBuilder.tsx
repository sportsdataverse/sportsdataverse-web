"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { warehouseInput, warehousePath } from "@lib/warehouseQuery";
import { initialQuery, leagueNames, type Query, type Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";

const field = "block w-full rounded-md border bg-background p-2";
export default function WarehouseBuilder() {
  const [query, set] = useState<Query>({ ...initialQuery("nba", "player_season_box_rates"),
    column: "minutes", operator: "gte", value: "500", order: "pts", descending: true });
  const [season, year] = useState("2025");
  const [pending, wait] = useState(false);
  const [message, report] = useState("");
  const [rows, show] = useState<Row[] | null>(null);
  const draft = warehouseInput.safeParse({ query, season });
  const patch = (update: Partial<Query>) => { set({ ...query, ...update }); show(null); report(""); };

  async function run() {
    if (!draft.success) return;
    wait(true); show(null); report("");
    try {
      const response = await fetch("/api/account/warehouse", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft.data),
      });
      const result = await response.json();
      if (response.ok) show(result.rows);
      else report(result.message || "Verify your access.");
    } catch { report("Unable to reach the API."); }
    finally { wait(false); }
  }

  return <section className="space-y-3 border-t pt-5 text-sm">
    <h2 className="text-xl font-semibold">Warehouse API builder</h2>
    <p>Use a dataset name from your workspace. Combine a season with a supported filter, including eligible non-indexed columns.
      Only the parameters below go to the API. Each run spends one call and the API checks your limits.</p>
    <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-3">
      <label>League<select value={query.league} className={field} onChange={e => patch({league: e.target.value as Query["league"]})}>
        {leagueNames.map(l => <option key={l}>{l}</option>)}</select></label>
      <label>Season<input className={field} value={season} onChange={e => { year(e.target.value); patch({}); }}/></label>
      <label>Dataset<input className={field} value={query.table} onChange={e => patch({ table: e.target.value })}/></label>
      <label>Column<input className={field} value={query.column} onChange={e => patch({ column: e.target.value })}/></label>
      <label>Condition<select className={field} value={query.operator} onChange={e => patch({operator: e.target.value as Query["operator"]})}>
        {Object.entries({eq:"Equals",ne:"Excludes",gte:"At least",lte:"At most",gt:"Above",lt:"Below"}).map(([k,v]) =>
          <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Value<input className={field} value={query.value} onChange={e => patch({ value: e.target.value })}/></label>
      <label>Order column<input className={field} value={query.order} onChange={e => patch({ order: e.target.value })}/></label>
      <label>Direction<select className={field} value={query.descending ? "desc" : "asc"} onChange={e => patch({ descending: e.target.value === "desc" })}>
        <option value="desc">Descending</option><option value="asc">Ascending</option></select></label>
      <label>Rows<input className={field} type="number" min={1} max={250} value={query.limit || ""} onChange={e => patch({ limit: Number(e.target.value) })}/></label>
    </fieldset>
    <p className="break-all font-mono">{draft.success ? warehousePath(draft.data) : "Use a year, valid columns, a second filter and 1–250 rows."}</p>
    <Button disabled={pending || !draft.success} onClick={run}>{pending ? "Running…" : "Run API query · 1 call"}</Button>
    {message && <p role="status">{message}</p>}
    {rows && <ResultTable rows={rows} />}
  </section>;
}
