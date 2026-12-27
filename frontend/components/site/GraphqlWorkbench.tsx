"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@components/ui/button";
import DataTable from "@components/DataTable";
import { resultTable } from "@lib/resultTable";
import { columns, documentFor, examples, historical, operation, validGraphKey, variablesFor, type Example } from "@lib/graphqlExamples";
import type { Row } from "@lib/workspaceQuery";

const field = "min-w-0 w-full rounded-md border bg-background p-3 font-mono text-sm";
type Props = { canStream: boolean; flags: { queries: boolean; live: boolean } };

export default function GraphqlWorkbench({ canStream, flags }: Props) {
  const [kind, choose] = useState<Example>("playerSeasons");
  return <section className="space-y-4 rounded-xl border bg-card p-5">
    <label className="grid max-w-sm gap-1 text-sm">Schema example
      <select className="rounded-md border bg-background p-2" value={kind} onChange={e => choose(e.target.value as Example)}>
        {Object.entries(examples).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    <Editor key={kind} kind={kind} canStream={canStream} flags={flags} />
  </section>;
}

function Editor({ kind, canStream, flags }: Props & { kind: Example }) {
  const [query, edit] = useState(() => documentFor(kind));
  const [variables, change] = useState(() => variablesFor(kind));
  const [pending, setPending] = useState(false);
  const [message, report] = useState("");
  const [rows, show] = useState<Row[]>([]);
  const active = useRef<AbortController | null>(null);
  const key = useRef<HTMLInputElement>(null);
  useEffect(() => () => { active.current?.abort(); }, []);
  const stream = kind === "subscription";
  const locked = !historical(kind) && !canStream;
  const enabled = !locked && flags.queries && (historical(kind) || flags.live);
  let vars: unknown;
  try { vars = JSON.parse(variables); } catch { /* Show validation below the editor. */ }
  const op = operation({ kind, query, variables: vars });
  const table = resultTable(rows);

  async function run() {
    if (!enabled || !op || active.current || !key.current) return;
    if (!validGraphKey(key.current.value.trim())) {
      key.current.value = "";
      return report("Enter your SportsDataverse API key.");
    }
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    show([]); setPending(true); report("Connecting…");
    try {
      const headers = { Authorization: "Bearer " + key.current.value.trim(), "Content-Type": "application/json" };
      key.current.value = "";
      const response = await fetch("/api/account/graphql", {
        method: "POST", headers, signal, cache: "no-store", redirect: "error",
        body: JSON.stringify({ kind, query: op.document, variables: op.variables }),
      });
      if (signal.aborted) return;
      if (stream && response.ok && response.body) {
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let pending = "", count = 0;
        report("Connected. Waiting for an update…");
        try {
          for (;;) {
            const chunk = await reader.read();
            if (signal.aborted) return;
            if (chunk.done) return report(`Connection closed · ${count} updates`);
            pending += decoder.decode(chunk.value, { stream: true });
            const lines = pending.split("\n");
            pending = lines.pop()!;
            for (const line of lines) {
              const event = JSON.parse(line);
              if (event.message) return report(event.message);
              report(`${event.type} · ${++count} updates`);
            }
          }
        } finally { await reader.cancel().catch(() => {}); }
      }
      const result = await response.json();
      if (signal.aborted) return;
      if (!response.ok) return report(result.message || "Unable to run that operation.");
      if (result.type) return report(`Snapshot connected · ${result.type}`);
      show(result.rows);
      report(`${result.rows.length} rows returned` + (result.total == null ? "" : ` of ${result.total}`));
    } catch {
      if (!signal.aborted) report("Could not finish the request. Check your connection.");
    } finally {
      active.current = null;
      setPending(false);
    }
  }

  return <div className="space-y-4 text-sm">
    {historical(kind)
      ? <p>Edit the fields inside <code>nodes</code> and the variables. Choose up to 100 rows. Available fields include {columns[kind].join(", ")}.</p>
      : <p>Replace GAME_ID with a numeric game ID. This checks the live type only. {stream && "The event stream lasts up to 45 seconds."}</p>}
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <label className="grid min-w-0 gap-1">GraphQL
        <textarea className={field} spellCheck={false} maxLength={4096} disabled={pending} rows={11} value={query}
          onChange={e => { edit(e.target.value); show([]); report(""); }} />
      </label>
      <label className="grid min-w-0 gap-1">Variables · JSON
        <textarea className={field} spellCheck={false} maxLength={2048} disabled={pending} rows={11} value={variables}
          onChange={e => { change(e.target.value); show([]); report(""); }} />
      </label>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" disabled={pending} onClick={() => {
        edit(documentFor(kind)); change(variablesFor(kind)); show([]); report("");
      }}>Reset example</Button>
      <span>{op ? `Estimated cost · ${op.units} ${op.units === 1 ? "unit" : "units"}`
        : "Check the example and variables before running."}</span>
      {historical(kind) && <span>Setting count to true adds 1,000 estimated rows.</span>}
    </div>
    {locked ? <p>Live checks require Live or Enterprise.</p>
      : !enabled ? <p>Execution is off. You can still edit the example and see the estimated cost.</p>
      : <div className="flex flex-wrap items-end gap-3">
        <label className="grid min-w-0 grow gap-1">Your API key · cleared after each run
          <input ref={key} disabled={pending} type="password" maxLength={132} className={field} autoComplete="off" spellCheck={false} placeholder="sdv_…" />
        </label>
        <Button disabled={pending || !op} onClick={run}>{stream ? "Subscribe" : "Run query"}</Button>
        <Button variant="outline" disabled={!pending} onClick={() => { active.current?.abort(); report("Stopped."); }}>Stop</Button>
      </div>}
    <p role="status">{message}</p>
    {table && <DataTable label={examples[kind]} {...table} />}
  </div>;
}
