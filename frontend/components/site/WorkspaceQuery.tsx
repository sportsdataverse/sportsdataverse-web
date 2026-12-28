"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { EmptyReview } from './SeasonReview';
import ProjectCheck from "./ProjectCheck";
import RequestInspector from "./RequestInspector";
import { diagnostic, type Diagnostic } from "@lib/requestInspector";
import PrivateJoin from "./PrivateJoin";
import MetricLab from "./MetricLab";
import ResultTable from "./ResultTable";
import ChartStudio from "./ChartStudio";
import SquareSeries from "./SquareSeries";
import { SaveQuery } from "./SavedProjects";
import { Button } from "@components/ui/button";
import { citedRows, evidenceLimit, evidenceQuery, followUp, interpret, type EvidenceAccess } from "@lib/workspaceEvidence";
import { ask, csv, curl, querySchema, queryString, type Query, type Row } from "@lib/workspaceQuery";

const field = "w-full rounded-md border bg-background px-3 py-2 text-sm";
export default function WorkspaceQuery({ initial, onSave = () => {}, bulk, chartStudio, evidence }: { bulk:boolean; chartStudio:boolean; evidence: EvidenceAccess; initial: Query; onSave?: () => void }) {
  const [draft, set] = useState(initial);
  const [question, setQuestion] = useState("");
  const [requested, optIn] = useState(false);
  const [reviewed, review] = useState(false);
  const [blocked, block] = useState(false);
  const optedIn = requested && evidence === "available" && !blocked;
  const preview = optedIn && reviewed ? evidenceQuery.safeParse(draft) : null;
  const [message, report] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, show] = useState<{query: Query; rows: Row[]; modified: string | null; countCsv: boolean; answer?: string} | null>(null);
  function patch(change: Partial<Query>) { set({ ...draft, ...change }); }
  function propose() {
    if (!optedIn) {
      const suggested = ask(question, draft);
      if (suggested) { set(suggested); report("Check the filters below, then run your query."); }
      else report("Try “Show 25 for 2025 by game_id” or “Top 10 by pts”.");
      return;
    }
    const suggestion = result?.answer ? followUp(question, result.query) : interpret(question, draft);
    if ("clarify" in suggestion) {
      review(false);
      return report(suggestion.clarify);
    }
    set(suggestion.query);
    review(true);
    report("Review the filters and order before approving. Edits update the request below.");
  }

  const { status: login } = useSession();
  const [history, inspect] = useState<Diagnostic[]>([]);
  const inspector = process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS === "1";
  useEffect(() => {
    function clear() { inspect([]); }
    if (login === "unauthenticated") clear();
    window.addEventListener("pagehide", clear);
    return () => window.removeEventListener("pagehide", clear);
  }, [login]);

  async function run() {
    if (optedIn && !preview?.success) return;
    const parsed = querySchema.safeParse(draft);
    if (!parsed.success) return report("Use 1–250 rows, valid column names and both parts of the filter.");
    setBusy(true);
    report("");
    try {
      const started = performance.now();
      const response = await fetch("/api/account/workspace", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(optedIn
          ? { action: "evidence", approved: true, query: parsed.data }
          : { action: "query", ...parsed.data }),
      });
      const data = await response.json();
      if (inspector && login === "authenticated") {
        const entry = diagnostic(parsed.data, response, data, performance.now() - started);
        inspect(previous => response.status === 401 ? [] : [entry,...previous].slice(0,10));
      }
      if (!response.ok) {
        if (optedIn && (response.status === 403 || response.status === 429)) {
          block(true);
          optIn(false);
          review(false);
        }
        return report(data.message);
      }
      show({ query: parsed.data, rows: data.data, modified: data.modified,
        countCsv: data.countCsv === true, answer: data.answer });
    } catch {
      report("Could not load rows. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return <div className="space-y-4 border-t pt-5">
    {inspector && login === "authenticated" && <RequestInspector history={history} />}
    <h3 className="font-semibold">Query {draft.league}.{draft.table}</h3>
    {evidence === "available" && !blocked ?
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={optedIn} disabled={busy} onChange={e => {
          optIn(e.target.checked); review(false); report("");
        }}/> Ask with evidence
      </label> :
      <p className="text-sm text-muted-foreground">{evidence === "upgrade"
        ? "Ask with evidence starts on Developer."
        : evidence === "exhausted" ? "Ask with evidence is paused until your monthly allowance resets."
        : "Ask with evidence is unavailable. Refresh to recheck access."} Manual filters remain available.</p>}
    {optedIn && <p className="text-sm text-muted-foreground">
      Questions stay in this browser. Use exact column names and up to one filter. Request at most {evidenceLimit} rows.
      Try “Top 5 by pts in 2025” or “Bottom 3 by ast where minutes &gt;= 500”.
      {result?.answer && <> Follow up on your last approved query with “What about 2024?”, “where minutes &gt; 500” or “show 3 rows”. A new filter replaces the previous one.</>}
    </p>}
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid grow gap-1 text-sm">{optedIn ? "Question" : "Ask with a pattern"}
        <input className={field} value={question} disabled={busy}
          onChange={e => { setQuestion(e.target.value); review(false); report(""); }}
          placeholder={optedIn ? "What was the highest pts in 2025?" : "Show 25 for 2025 by game_id"} />
      </label>
      <Button variant="outline" disabled={busy} onClick={propose}>{optedIn ? "Preview filters" : "Fill filters"}</Button>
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
      <label>Rows<input type="number" min="1" max={optedIn ? evidenceLimit : 250} className={field} value={draft.limit || ""} onChange={e => patch({limit:Number(e.target.value)})}/></label>
    </div>
    {preview && <p className="break-all rounded-md bg-muted p-3 text-sm">
      {preview.success ? <>Planned request · <code>{queryString(preview.data)}</code></>
        : "Choose an order column, one complete filter or none, and 1–25 rows. Seasons must be 1850–2100."}
    </p>}
    <Button disabled={busy || (optedIn && !preview?.success)} onClick={run}>
      {busy ? "Running…" : optedIn ? "Approve and run · 1 call" : "Run query · 1 call"}
    </Button>
    {!optedIn && <SaveQuery query={draft} onSave={onSave}/>}
    <p role="status" className="text-sm">{message}</p>
    {result && <div className="space-y-3">
      <h4 className="font-semibold">Last successful query · {result.rows.length} rows</h4>
      <p className="text-xs text-muted-foreground">Dataset updated · {result.modified ?? "Time unavailable from source"}</p>
      <ProjectCheck query={result.query} rows={result.rows}/>
      {result.answer && <div className="space-y-1 rounded-md border p-3 text-sm">
        <p role="status" className="font-medium">{result.answer}</p>
        <p className="break-all text-muted-foreground">Source · <code>{queryString(result.query)}</code></p>
        <p>Source numbers follow the original response. Searching or sorting the table leaves the answer unchanged.</p>
        {result.rows.some(r => typeof r[result.query.order] === "number") &&
          <details open><summary className="cursor-pointer font-semibold">Suggested chart · {result.query.order} by source row</summary>
            <p>Squares show numeric values in the original CSV order. Missing values keep their source number in the table.</p>
            <SquareSeries rows={result.rows} metric={result.query.order} />
          </details>}
        <SaveQuery query={result.query} onSave={onSave} />
      </div>}
      {chartStudio && !result.rows.length ? <EmptyReview key={JSON.stringify(result.query)} query={result.query}/> : <ResultTable key={JSON.stringify(result.query)} rows={result.rows} cited={Boolean(result.answer)} />}
      {chartStudio && process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS === "1" && result.rows.length > 0 &&
        <MetricLab key={JSON.stringify([result.query, result.rows])} rows={result.rows} />}
      {bulk && chartStudio && process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS === "1" && result.rows.length > 0 &&
        <PrivateJoin key={"private-" + JSON.stringify([result.query, result.rows])} rows={result.rows} />}
      <ChartStudio key={"chart" + JSON.stringify(result.query)} rows={result.rows} query={result.query} paid={chartStudio} />
      <pre className="overflow-auto rounded-md bg-muted p-3 text-xs">{curl(result.query)}</pre>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={async () => {
          try { await navigator.clipboard.writeText(curl(result.query)); report("Copied. Set SDV_API_KEY in your shell."); }
          catch { report("Select and copy the example above."); }
        }}>Copy curl</Button>
        {result.rows.length > 0 && <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => {
          const link = document.createElement("a");
          const exported = result.answer ? citedRows(result.rows) : result.rows;
          link.href = URL.createObjectURL(new Blob([csv(exported)], {type: "text/csv;charset=utf-8"}));
          link.download = result.query.table + ".csv"; link.click();
          if (result.countCsv) void fetch("/api/account/workspace", {
            method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "csv_export" }),
          }).catch(() => {});
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }}>Download all query rows as CSV</Button>}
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
