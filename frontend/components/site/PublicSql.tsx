"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { assets, fields, example, previewSql } from "@lib/publicSql";
import { csv, type Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";
import SquareSeries from "./SquareSeries";

export default function PublicSql() {
  const [sql, setSql] = useState(example);
  const [file, select] = useState(assets[0].file);
  const [busy, run] = useState(false);
  const [error, report] = useState("");
  const [rows, show] = useState<Row[] | null>(null);
  const asset = assets.find(a => a.file === file)!;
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
      show(await runPublicSql(sql, file));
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
    <label className="grid gap-2">SQL
      <textarea value={sql} maxLength={2000} disabled={busy} spellCheck={false} rows={7}
        className="w-full rounded-md border bg-muted p-4 font-mono"
        onChange={e => { setSql(e.target.value); show(null); }} />
    </label>
    <div className="flex flex-wrap gap-2">
      <Button disabled={busy} onClick={execute}>{busy ? "Running…" : "Run locally"}</Button>
      <Button variant="outline" disabled={busy} onClick={() => { setSql(example); show(null); }}>Reset example</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    {rows && <>
      <div>{rows.length} rows · {file}</div>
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
