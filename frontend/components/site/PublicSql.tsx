"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { assets, fields, example, previewSql } from "@lib/publicSql";
import { csv, type Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";
import { compareExample, template } from "@lib/sqlTemplate";
import SquareSeries from "./SquareSeries";

export default function PublicSql({ advanced = false }: { advanced?: boolean }) {
  const sample = advanced ? compareExample : example;
  const [sql, setSql] = useState(sample);
  const [comparison, compare] = useState("2024.csv");
  const [file, select] = useState(assets[0].file);
  const [busy, run] = useState(false);
  const [error, report] = useState("");
  const [rows, show] = useState<Row[] | null>(null);
  const asset = assets.find(a => a.file === file)!;
  const draft = template.safeParse({version: 1, sql, file, comparison});
  const keys = Object.keys(rows?.[0] ?? {});
  const metric = keys.findLast(key => rows?.some(r => typeof r[key] === "number"));
  const label = keys.find(key => typeof rows?.[0][key] === "string");

  async function execute() {
    show(null);
    report("");
    try { previewSql(sql); } catch (e) { report((e as Error).message); return; }
    run(true);
    try {
      const { runPublicSql } = await import("@lib/runPublicSql");
      show(await runPublicSql(sql, file, advanced ? comparison : undefined));
    } catch {
      report("Could not run this query. Check the columns, switch to CSV or retry the release download.");
    } finally { run(false); }
  }

  return <section className="space-y-4 text-sm">
    <p>Run one SELECT in DuckDB on this device. Public release downloads use no API calls or account credentials.
      The result and CSV include up to 250 rows.</p>
    <div className="flex flex-wrap items-center gap-3">
      <label>NBA team season stats <select className="rounded-md border bg-background p-2"
        value={file} disabled={busy} onChange={e => { select(e.target.value); show(null); }}>
        {assets.map(asset => <option key={asset.file}>{asset.file}</option>)}
      </select></label>
      <a href={asset.url} className="underline">Source file · ESPN via SportsDataverse</a>
    </div>
    <p>One row per team and statistic. Use <code>stats</code> with <code>{fields}</code>.
      Filter to one stat such as <code>totalRebounds</code> or <code>gamesPlayed</code> before adding values.</p>
    {advanced && <div className="space-y-3 rounded-lg border p-3">
      <label>Join a second season as <code>comparison</code>{" "}
        <select className="rounded-md border bg-background p-2" value={comparison} disabled={busy}
          onChange={e => { compare(e.target.value); show(null); }}>
          {assets.map(asset => <option key={asset.file}>{asset.file}</option>)}
        </select>
      </label>
      <p>Choose two different years. Save the SQL and both release names as a local template. Review any imported SQL before running it.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" disabled={busy || !draft.success} onClick={() => {
          if (!draft.success) return;
          const a = document.createElement("a");
          a.download = "sdv-sql-template.json";
          a.href = URL.createObjectURL(new Blob([JSON.stringify(draft.data, null, 2)], {type: "application/json"}));
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }}>Save SQL template</Button>
        <label>Open template <input type="file" accept=".json" disabled={busy} onChange={async e => {
          const source = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (!source) return;
          run(true);
          try {
            if (source.size > 16000) throw new Error();
            const saved = template.parse(JSON.parse(await source.text()));
            setSql(saved.sql); select(saved.file); compare(saved.comparison); show(null); report("");
          } catch { report("Choose a valid SQL template with two different published seasons."); }
          finally { run(false); }
        }}/></label>
      </div>
    </div>}
    <label className="grid gap-2">SQL
      <textarea value={sql} maxLength={2000} disabled={busy} spellCheck={false} rows={7}
        className="w-full rounded-md border bg-muted p-4 font-mono"
        onChange={e => { setSql(e.target.value); show(null); }} />
    </label>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy || advanced && file.slice(0, 4) === comparison.slice(0, 4)} onClick={execute}>{busy ? "Running…" : "Run locally"}</Button>
      <Button variant="outline" disabled={busy} onClick={() => { setSql(sample); show(null); }}>Reset example</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    {rows && <>
      <div>{rows.length} rows · {file}{advanced ? " + " + comparison : ""}</div>
      {metric && <SquareSeries rows={rows} metric={metric} label={label} />}
      <ResultTable rows={rows} />
      {rows.length > 0 && <Button variant="outline" onClick={() => {
        const a = document.createElement("a");
        a.download = "nba-team-stats.csv";
        a.href = URL.createObjectURL(new Blob([csv(rows)], { type: "text/csv" }));
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }}>Download all result rows</Button>}
    </>}
  </section>;
}
