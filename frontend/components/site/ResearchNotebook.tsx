"use client";
import { useState } from "react";
import { Button } from "@components/ui/button";
import {
  initial,
  notebook,
  runCell,
  restoreBook,
  type Cell,
} from "@lib/researchNotebook";
import { assets } from "@lib/publicSql";
import { csv } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";
import SquareSeries from "./SquareSeries";

function download(name: string, body: string) {
  const url = URL.createObjectURL(
    new Blob([body], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.download = name;
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
type Entry = { input: Cell; result?: Awaited<ReturnType<typeof runCell>> };
const field = "block w-full rounded border bg-background p-2";
export default function ResearchNotebook({ owner }: { owner: string }) {
  const [cells, set] = useState<Entry[]>([{ input: initial }]);
  const [message, report] = useState("");
  const [busy, wait] = useState(false);
  function edit(i: number, patch: Partial<Cell>) {
    set((old) =>
      old.map((c, n) => (n === i ? { input: { ...c.input, ...patch } } : c)),
    );
  }
  async function run(i: number) {
    wait(true);
    report("");
    try {
      const entry = cells[i];
      const result = await runCell(
        entry.input,
        async () =>
          (
            await fetch("/api/account/notebook", {
              method: "POST",
              body: owner,
              cache: "no-store",
            })
          ).status === 204,
        async (sql, file) => {
          const { runPublicSql } = await import("@lib/runPublicSql");
          return (await runPublicSql(sql, file)).rows;
        },
      );
      set((old) => old.map((c) => (c === entry ? { ...c, result } : c)));
    } catch {
      set((old) => old.map((c) => ({ input: c.input })));
      report(
        "Check your access, release and SELECT expression. Previous results have been cleared.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="min-w-0 space-y-3 rounded-xl border p-5">
      <h2 className="text-xl font-semibold">Research notebook</h2>
      <p>
        Use a public season as stats. Each cell supports Markdown headings,
        bullets and a numeric :minimum parameter. Results stay on this page
        until edited. Save definitions as JSON and results as CSV. No private
        uploads are available here.
      </p>
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {cells.map(({ input, result }, i) => {
          const metric = Object.keys(result?.rows[0] ?? {}).find(
            (k) => typeof result?.rows[0][k] === "number",
          );
          return (
            <article key={i} className="min-w-0 space-y-3 border-t pt-4">
              <h3 className="font-semibold">Cell {i + 1}</h3>
              <label>
                Notes
                <textarea
                  className={field}
                  maxLength={2000}
                  value={input.markdown}
                  onChange={(e) => edit(i, { markdown: e.target.value })}
                />
              </label>
              <div className="break-words">
                {input.markdown.split("\n").map((line, k) =>
                  line.startsWith("# ") ? (
                    <h4 key={k} className="font-semibold">
                      {line.slice(2)}
                    </h4>
                  ) : line.startsWith("- ") ? (
                    <p key={k}>• {line.slice(2)}</p>
                  ) : (
                    <p key={k}>{line}</p>
                  ),
                )}
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <label>
                  Release
                  <select
                    className={field}
                    value={input.file}
                    onChange={(e) => edit(i, { file: e.target.value })}
                  >
                    {assets.map((a) => (
                      <option key={a.file}>{a.file}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Minimum
                  <input
                    className={field}
                    type="number"
                    min={-100000}
                    max={100000}
                    value={input.minimum}
                    onChange={(e) =>
                      edit(i, { minimum: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
              <label>
                Read-only SQL
                <textarea
                  className={field + " font-mono text-sm"}
                  rows={5}
                  maxLength={2000}
                  value={input.sql}
                  onChange={(e) => edit(i, { sql: e.target.value })}
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <Button onClick={() => run(i)}>Run cell</Button>
                {cells.length > 1 && (
                  <Button
                    variant="outline"
                    onClick={() => set(cells.filter((_, n) => n !== i))}
                  >
                    Remove cell
                  </Button>
                )}
              </div>
              {result && (
                <>
                  <p className="break-all text-xs">
                    {result.file} · Result SHA-256 {result.hash}
                  </p>
                  {metric && (
                    <SquareSeries
                      rows={result.rows}
                      metric={metric}
                      label={Object.keys(result.rows[0])[0]}
                    />
                  )}
                  <ResultTable rows={result.rows} />
                  <Button
                    variant="outline"
                    onClick={() =>
                      download("cell-" + (i + 1) + ".csv", csv(result.rows))
                    }
                  >
                    Download result
                  </Button>
                </>
              )}
            </article>
          );
        })}
        <div className="flex flex-wrap gap-3">
          <Button
            disabled={cells.length >= 8}
            onClick={() => set([...cells, { input: initial }])}
          >
            Add cell
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              try {
                const raw = JSON.stringify(
                  notebook.parse({
                    version: 1,
                    cells: cells.map((c) => c.input),
                  }),
                );
                restoreBook(raw);
                download("notebook.json", raw);
              } catch {
                report("Check all cells before saving.");
              }
            }}
          >
            Save notebook
          </Button>
          <label>
            Open notebook
            <input
              className={field}
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                wait(true);
                try {
                  if (file.size > 100000) throw Error();
                  set(
                    restoreBook(await file.text()).map((input) => ({ input })),
                  );
                  report("Review imported cells before running.");
                } catch {
                  report(
                    "Invalid notebook. Choose a valid JSON notebook up to 100 KB.",
                  );
                } finally {
                  wait(false);
                }
              }}
            />
          </label>
        </div>
      </fieldset>
      <p role="status">{busy ? "Working…" : message}</p>
    </section>
  );
}
