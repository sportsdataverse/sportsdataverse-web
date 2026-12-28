"use client";
import { useState } from "react";
import { changeProjects } from "./SavedProjects";
import { Button } from "@components/ui/button";
import type { Saved } from "@lib/projects";
import { contract, excelSource, excelQuery } from "@lib/clientKit";

export function fileLink(name: string, body: string) {
  return (
    <a
      className="inline-flex min-h-11 items-center font-semibold underline"
      href={"data:text/plain;charset=utf-8," + encodeURIComponent(body)}
      download={name}
    >
      Download {name}
    </a>
  );
}
export default function ClientKit() {
  const [items, set] = useState<Saved[]>([]);
  const [busy, wait] = useState(false);
  const [message, say] = useState("");
  const [code, show] = useState("");
  async function load() {
    set([]);
    wait(true);
    say("");
    show("");
    try {
      const response = await changeProjects({ action: "list" });
      set(response.items);
      if (!response.items.length) say("Save a query in the workspace first.");
    } catch {
      say("Could not load saved queries. Check your session and retry.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">
          Check a saved query in your build
        </h2>
        <p>
          Generate a Node test for a single JSON response. It uses the saved row
          limit and the field names you enter. Filter values and customer rows
          stay out of the file.
        </p>
        <Button className="min-h-11" onClick={load} disabled={busy}>
          {busy ? "Loading…" : "Load my saved queries"}
        </Button>
        {items.length > 0 && (
          <form
            className="grid gap-4"
            onChange={() => {
              say("");
              show("");
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const read = (k: string) => String(data.get(k) || "");
              try {
                const item = items.find((i) => i.id === read("saved"))!;
                show(
                  contract(
                    item.query,
                    read("fields"),
                    read("nullable"),
                    read("key"),
                  ),
                );
                say("Review the generated script before downloading.");
              } catch (err) {
                show("");
                say((err as Error).message);
              }
            }}
          >
            <label className="grid gap-2">
              Saved query
              <select
                name="saved"
                className="min-h-11 w-full rounded-md border bg-background px-2"
              >
                {items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.project} / {i.name} · {i.query.league}.{i.query.table}
                  </option>
                ))}
              </select>
            </label>
            {Object.entries({
              fields: "Required columns",
              nullable: "Allow null",
              key: "Unique key",
            }).map(([name, label], i) => (
              <label key={name} className="grid gap-2">
                {label}
                <input
                  maxLength={1024}
                  className="min-h-11 rounded-md border bg-background px-3"
                  name={name}
                  defaultValue={
                    ["game_id, home_score", "home_score", "game_id"][i]
                  }
                />
              </label>
            ))}
            <Button className="min-h-11">Generate test</Button>
          </form>
        )}
        <p role="status">{message}</p>
        {code && (
          <>
            <pre
              className="max-h-72 overflow-auto rounded bg-muted p-4 text-sm"
              tabIndex={0}
            >
              {code}
            </pre>
            {fileLink("contract.mjs", code)}
            <p>
              Run node contract.mjs for synthetic rows or node contract.mjs
              response.json for your own export.
            </p>
          </>
        )}
      </section>
      <section className="space-y-3 rounded-xl border p-5">
        <h2 className="text-xl font-semibold">
          Refresh three historical scores in Excel
        </h2>
        <p>
          Use Python 3.10+ with SDV_API_KEY in your local environment. Run
          python scores.py in a dedicated folder to replace sdv-scores.csv with
          the latest tutorial results. Each refresh requests one page.
        </p>
        {fileLink("scores.py", excelSource)}
        <p>
          Create a text parameter named ScoresPath in Power Query with the full
          CSV path. Paste this query into the advanced editor and load it to a
          table named Scores. Keep formulas in a separate sheet using structured
          references.
        </p>
        <pre
          className="overflow-auto rounded bg-muted p-4 text-sm"
          tabIndex={0}
        >
          {excelQuery}
        </pre>
        {fileLink("Scores.pq", excelQuery)}
        <p>
          Wait for the previous refresh to finish. Run the script again and
          choose Refresh All after it succeeds. If the CSV is locked, close
          the workbook, run the script and reopen the workbook to refresh.
          Share only the script and
          query template. Workbooks may retain cached rows. Recipients must use
          their own API key and local path.
        </p>
      </section>
    </div>
  );
}
