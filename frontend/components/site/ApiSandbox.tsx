"use client";

import { useState } from "react";
import { sandboxExport, sandboxPage, type SandboxDraft } from "@lib/apiSandbox";
import { resultTable } from "@lib/resultTable";
import DataTable from "@components/DataTable";
import { Button } from "@components/ui/button";

const actions = "grid grid-cols-2 gap-2 max-sm:[&_button]:px-1 sm:flex sm:flex-wrap";
const initial = { season: "2025", limit: "3", offset: "0" };
const scenarios = [
  ["Empty season", { ...initial, season: "2024" }],
  ["Last page", { ...initial, limit: "4", offset: "4" }],
  ["Bad request", { ...initial, limit: "0" }],
] as const;

function download(page: ReturnType<typeof sandboxPage>) {
  const json = sandboxExport(page);
  if (!json) return;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  a.download = "sdv-synthetic-schedule.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export default function ApiSandbox() {
  const [draft, change] = useState<SandboxDraft>(initial);
  const [mode, setMode] = useState<"edited" | "ready" | "limited">("ready");
  const preview = sandboxPage(draft, mode === "limited");
  const page = mode === "edited" ? null : preview;
  const response = page?.response;
  const table = page?.scores?.length ? resultTable(page.scores) : null;

  function run(request: SandboxDraft) {
    change(request);
    setMode("ready");
  }

  return (
    <section
      className="min-w-0 space-y-3 rounded-lg border p-3 sm:p-4 [&_button]:min-h-11"
      aria-label="Synthetic API sandbox"
    >
      <h2 className="font-headline text-xl font-bold">API sandbox · Synthetic data</h2>
      <p>Practice with six fictional games from 2025. Everything runs in this browser without an API key,
        network request or quota charge.</p>
      <div className={actions}>
        {scenarios.map(([name, request]) =>
          <Button key={name} variant="outline" onClick={() => run(request)}>{name}</Button>)}
        <Button variant="outline" onClick={() => run(initial)}>Reset</Button>
      </div>
      <form className="space-y-3" noValidate onSubmit={e => {
        e.preventDefault();
        run(draft);
      }}>
        <div className="grid max-w-sm grid-cols-3 gap-2">
          {(["season", "limit", "offset"] as const).map(k =>
            <label className="grid min-w-0 gap-1 capitalize" key={k}>{k}
              <input type="number" inputMode="numeric" className="min-h-11 min-w-0 w-full rounded border bg-background p-2"
                required value={draft[k]} onChange={e => {
                  change({ ...draft, [k]: e.target.value });
                  setMode("edited");
                }} />
            </label>)}
        </div>
        {preview.url && <code className="block break-all text-sm">GET {preview.url}</code>}
        <div className={actions}>
          <Button type="submit">Simulate</Button>
          <Button type="button" variant="outline" disabled={!preview.url}
            onClick={() => setMode("limited")}>Simulate 429</Button>
        </div>
      </form>

      <p className="text-sm font-medium" role="status">
        {response ? <>{response.status} · {response.status === 200 ? page.progress : response.message}
          {response.status === 429 && ` A client would wait ${response.retryAfter} seconds. Skip the wait here to retry the same page.`}</>
          : "Request changed. Simulate to see the new response."}
      </p>
      {response?.status === 429 &&
        <Button variant="outline" onClick={() => run(draft)}>Retry now</Button>}
      {page && response?.status === 200 && <>
        <div className={actions}>
          <Button variant="outline" disabled={page.previous == null}
            onClick={() => run({ ...draft, offset: String(page.previous) })}>Previous page</Button>
          <Button variant="outline" disabled={response.next == null}
            onClick={() => run({ ...draft, offset: String(response.next) })}>Next page</Button>
        </div>
        {table && <>
          <p className="text-sm">Home margin is the home score minus the away score.</p>
          <DataTable label="Synthetic scores and home margins" spec={table.spec} rows={table.rows} />
        </>}
      </>}
      {page && <>
        <details>
          <summary className="cursor-pointer py-3 text-sm font-semibold">Response JSON</summary>
          <pre className="max-h-96 max-w-full overflow-auto rounded bg-muted p-3 text-sm">
            {JSON.stringify(page.response, null, 2)}
          </pre>
        </details>
        {page.url && <Button variant="outline" onClick={() => download(page)}>Save synthetic JSON</Button>}
      </>}
    </section>
  );
}
