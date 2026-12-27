"use client";

import { useState } from "react";
import { SaveQuery } from "./SavedProjects";
import { Button } from "@components/ui/button";
import { ask, csv, curl, displayCell, querySchema, type Query, type Row } from "@lib/workspaceQuery";

const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";
export function ResultTable({ rows }: { rows: Row[] }) {
  const columns = Object.keys(rows[0] ?? {});
  if (!rows.length) return <p>No matching rows. Try another season or filter.</p>;
  return <div className="max-h-96 overflow-auto rounded-lg border">
    <table className="w-full text-left text-sm tabular-nums">
      <thead className="sticky top-0 bg-muted"><tr>{columns.map(k => <th className="px-3 py-2" key={k}>{k}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr className="border-t even:bg-muted/30" key={i}>
        {columns.map(k => <td key={k} className="max-w-72 truncate px-3 py-2" title={displayCell(row[k])}>{displayCell(row[k])}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

export default function WorkspaceQuery({ initial, onSave, bulk }: { bulk:boolean; initial: Query; onSave: () => void }) {
  const [draft, set] = useState(initial);
  const [question, setQuestion] = useState("");
  const [message, report] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, show] = useState<{query: Query; rows: Row[]; modified: string | null} | null>(null);
  function patch(change: Partial<Query>) { set({ ...draft, ...change }); }
  async function run() {
    const parsed = querySchema.safeParse(draft);
    if (!parsed.success) return report("Use 1–250 rows, valid column names and both parts of the filter.");
    setBusy(true);
    report("");
    try {
      const response = await fetch("/api/account/workspace", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "query", ...parsed.data }),
      });
      const data = await response.json();
      if (!response.ok) return report(data.message);
      show({ query: parsed.data, rows: data.data, modified: data.modified });
    } catch {
      report("Could not load rows. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return <div className="space-y-4 border-t pt-5">
    <h3 className="font-semibold">Query {draft.league}.{draft.table}</h3>
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid grow gap-1 text-sm">Ask with a pattern
        <input className={field} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Show 25 for 2025 by game_id" />
      </label>
      <Button variant="outline" onClick={() => {
        const suggested = ask(question, draft);
        if (suggested) { set(suggested); report("Check the filters below, then run your query."); }
        else report("Try “Show 25 for 2025” or “Top 10 by pts”.");
      }}>Fill filters</Button>
    </div>
    <div className="grid gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
      <label>Filter column<input className={field} placeholder="season" value={draft.column} onChange={e => patch({ column: e.target.value })}/></label>
      <label>Condition<select className={field} value={draft.operator} onChange={e => patch({ operator: e.target.value as Query["operator"] })}>
        {Object.entries({eq:"Equals",ne:"Excludes",gte:"At least",lte:"At most",gt:"Above",lt:"Below"}).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Value<input className={field} placeholder="2025" value={draft.value} onChange={e => patch({value:e.target.value})}/></label>
      <label>Order by<input className={field} placeholder="game_id" value={draft.order} onChange={e => patch({order:e.target.value})}/></label>
      <label>Direction<select className={field} value={draft.descending ? "desc":"asc"} onChange={e => patch({ descending:e.target.value === "desc" })}>
        <option value="asc">Ascending</option><option value="desc">Descending</option>
      </select></label>
      <label>Rows<input type="number" min="1" max="250" className={field} value={draft.limit || ""} onChange={e => patch({limit:Number(e.target.value)})}/></label>
    </div>
    <Button disabled={busy} onClick={run}>{busy ? "Running…" : "Run query · 1 call"}</Button>
    <SaveQuery query={draft} onSave={onSave}/>
    <p role="status" className="text-sm">{message}</p>
    {result && <div className="space-y-3">
      <h4 className="font-semibold">Last successful query · {result.rows.length} rows</h4>
      <p className="text-xs text-muted-foreground">Dataset updated · {result.modified ?? "Time unavailable from source"}</p>
      <ResultTable rows={result.rows} />
      <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">{curl(result.query)}</pre>
      <div className="flex gap-2">
        <Button variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(curl(result.query)); report("Copied. Set SDV_API_KEY in your shell."); }
          catch { report("Select and copy the example above."); }
        }}>Copy curl</Button>
        {result.rows.length > 0 && <Button variant="outline" onClick={() => {
          const link = document.createElement("a");
          link.href = URL.createObjectURL(new Blob([csv(result.rows)], {type: "text/csv;charset=utf-8"}));
          link.download = result.query.table + ".csv"; link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }}>Download CSV</Button>}
      </div>
    </div>}
    {bulk ? <form className="space-y-3 border-t pt-4" method="post" action="/api/account/season" target="_blank" rel="noopener">
      <h4 className="font-semibold">Full season · {draft.league}.{draft.table}</h4>
      <p className="text-sm text-muted-foreground">Downloads every row for one season. Preview filters and row limits apply only to the grid. The table must have a season column.</p>
      <input type="hidden" name="league" value={draft.league}/>
      <input type="hidden" name="table" value={draft.table}/>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Season<input className={field} type="number" min="1850" max="2100" required name="season"
          defaultValue={draft.column === "season" && draft.operator === "eq" ? draft.value : ""} placeholder="2025"/></label>
        <label className="text-sm">File<select name="format" className={field}><option value="csv">CSV</option><option value="parquet">Parquet</option></select></label>
        <Button type="submit" variant="outline">Download season · 1 call</Button>
      </div>
    </form> : <p className="text-sm text-muted-foreground">Full season downloads start on Developer. You can still save the preview as CSV.</p>}
  </div>;
}
