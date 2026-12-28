"use client";

import { useEffect, useRef, useState } from "react";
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
import { evidenceLimit, followUp, interpret, type EvidenceAccess } from "@lib/workspaceEvidence";
import QueryDraft from "./QueryDraft";
import { isQueryPage, planQuery, recovery } from "@lib/queryPlan";
import { ask, workspaceCsv, curl, queryString, type Query, type Row } from "@lib/workspaceQuery";

const field = "min-h-11 w-full min-w-0 rounded-md border bg-background px-3 py-2 text-base";
type Props = { bulk:boolean; chartStudio:boolean; evidence: EvidenceAccess; initial: Query; onSave?: () => void };

export default function WorkspaceQuery(props: Props) {
  // The tutorial mounts this form directly, outside the saved-project session boundary.
  const { status, data } = useSession();
  if (status === "loading") return <p role="status">Checking your session…</p>;
  if (status !== "authenticated") return <p role="alert">Sign in again to use the workspace.</p>;
  return <QueryEditor key={data?.owner} {...props}/>;
}

function QueryEditor({ initial, onSave = () => {}, bulk, chartStudio, evidence }: Props) {
  const [draft, set] = useState(initial);
  const [question, setQuestion] = useState("");
  const [requested, optIn] = useState(false);
  const [reviewed, review] = useState(false);
  const [blocked, block] = useState(false);
  const optedIn = requested && evidence === "available" && !blocked;
  const plan = planQuery(draft, optedIn);
  const active = useRef<AbortController | null>(null);
  const [previous, remember] = useState<Query>();
  const [expired, expire] = useState("");
  const [message, report] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, show] = useState<{query: Query; received: string; rows: Row[]; modified: string | null; countCsv: boolean; answer?: string} | null>(null);
  function patch(change: Partial<Query>) { set({ ...draft, ...change }); report(""); }
  function restore(source: "original" | "previous") {
    set(source === "previous" && previous ? previous : initial);
    setQuestion("");
    optIn(false);
    review(false);
    report("Manual settings restored. Run the query to fetch new rows.");
  }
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

  const [history, inspect] = useState<Diagnostic[]>([]);
  const inspector = process.env.NEXT_PUBLIC_SDV_RESEARCH_TOOLS === "1";

  function stop() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    report("Stopped waiting. A request already sent may still count toward usage.");
  }

  useEffect(() => {
    function clear() {
      if (active.current) stop();
      inspect([]);
      remember(undefined);
      show(null);
    }
    window.addEventListener("pagehide", clear);
    return () => {
      active.current?.abort();
      window.removeEventListener("pagehide", clear);
    };
  }, []);

  async function run() {
    const query = plan.query;
    if (active.current || !query || (optedIn && !reviewed)) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    show(null); // Previous rows and exports cannot be mistaken for this attempt.
    report("");
    try {
      const started = performance.now();
      const response = await fetch("/api/account/workspace", {
        method: "POST", headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify(optedIn
          ? { action: "evidence", approved: true, query }
          : { action: "query", ...query }),
      });
      const data: unknown = response.ok ? await response.json().catch(() => null) : null;
      if (controller.signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        inspect([]);
        remember(undefined);
        if (response.status === 401) return expire(recovery(response));
      } else if (inspector) {
        const entry = diagnostic(query, response, data, performance.now() - started);
        inspect(previous => [entry,...previous].slice(0,10));
      }
      if (!response.ok) {
        if (optedIn && (response.status === 403 || response.status === 429)) {
          block(true);
          optIn(false);
          review(false);
        }
        return report(recovery(response));
      }
      if (!isQueryPage(data, query.limit, optedIn)) {
        return report("Could not verify the returned rows. Check usage before trying again.");
      }
      remember(query);
      show({ query, received: new Date().toISOString(), rows: data.data, modified: data.modified,
        countCsv: data.countCsv, answer: data.answer });
    } catch {
      if (!controller.signal.aborted) report("Connection interrupted. Check your connection and usage before retrying.");
    } finally {
      // A canceled request can settle after its replacement.
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  if (expired) return <p role="alert">{expired}</p>;

  return <div className="space-y-4 border-t pt-5">
    {inspector && <RequestInspector history={history} />}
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
      <label className="grid min-w-0 grow gap-1 text-sm">{optedIn ? "Question" : "Ask with a pattern"}
        <input className={field} value={question} disabled={busy}
          onChange={e => { setQuestion(e.target.value); review(false); report(""); }}
          placeholder={optedIn ? "What was the highest pts in 2025?" : "Show 25 for 2025 by game_id"} />
      </label>
      <Button className="min-h-11" variant="outline" disabled={busy} onClick={propose}>{optedIn ? "Preview filters" : "Fill filters"}</Button>
    </div>
    <QueryDraft draft={draft} plan={plan} previous={previous} busy={busy} evidence={optedIn}
      needsPreview={optedIn && !reviewed} patch={patch} restore={restore}/>
    <div className="flex flex-wrap items-center gap-2">
      <Button className="min-h-11" disabled={busy || !plan.query || (optedIn && !reviewed)} onClick={run}>
        {busy ? "Running…" : optedIn ? "Approve and run · 1 call" : "Run query · 1 call"}
      </Button>
      {busy && <Button className="min-h-11" variant="outline" onClick={stop}>Stop waiting</Button>}
    </div>
    {!optedIn && plan.query && <SaveQuery query={plan.query} onSave={onSave}/>}
    <p role="status" className="text-sm">{busy ? "A request already sent may count even if you stop waiting." : message}</p>
    {result && <div className="space-y-3">
      <h4 className="font-semibold">Last successful query · {result.rows.length} rows</h4>
      <p className="text-sm">Received <time dateTime={result.received}>{result.received.slice(0, 19).replace("T", " ")} UTC</time>
        {result.rows.length === result.query.limit && " · Row limit reached. More rows may match."}</p>
      {!result.answer && <p className="break-all text-sm">Source · <code>{queryString(result.query)}</code></p>}
      {plan.request !== queryString(result.query) &&
        <p className="text-sm font-medium">These results and exports still use the last successful request. Run your edited filters to update them.</p>}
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
      {chartStudio && !result.rows.length ? <EmptyReview key={JSON.stringify(result.query)} query={result.query}/> : <ResultTable key={JSON.stringify(result.query)} rows={result.rows} workspace cited={Boolean(result.answer)} />}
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
        {result.rows.some(row => Object.keys(row).length > 0) && <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => {
          const link = document.createElement("a");
          const exported = workspaceCsv(result.rows, Boolean(result.answer));
          link.href = URL.createObjectURL(new Blob([exported], {type: "text/csv;charset=utf-8"}));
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
