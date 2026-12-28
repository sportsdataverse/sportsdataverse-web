"use client";

import Image from "next/image";
import ChartBrandEditor from "./ChartBrandEditor";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@components/ui/button";
import { axes, chartCoverage, chartSchema, chartSummary, chartSvg, trendConflicts, type Chart } from "@lib/chartStudio";
import { ALL_PAIRS_CAP } from "@lib/platform/chartTokens";
import { columnLabel } from "@lib/resultTable";
import type { Query, Row } from "@lib/workspaceQuery";

const field = "w-full min-w-0 min-h-11 rounded-md border bg-background px-3 py-2 text-base";

function Summary({ text }: { text: string }) {
  const [status, update] = useState<"ready" | "copying" | "copied" | "manual">("ready");
  async function copy() {
    update("copying");
    try { await navigator.clipboard.writeText(text); update("copied"); }
    catch { update("manual"); }
  }
  return <div className="space-y-2 text-sm">
    {status === "manual"
      ? <textarea className={field} aria-label="Chart summary" readOnly rows={7} value={text} onFocus={e => e.target.select()} />
      : <p className="whitespace-pre-wrap tabular-nums">{text}</p>}
    <Button type="button" className="h-auto min-h-11 max-w-full whitespace-normal" variant="outline" disabled={status === "copying"} onClick={copy}>
      Copy chart summary
    </Button>
    <p role="status">{status === "copied" ? "Chart summary copied." :
      status === "manual" ? "Clipboard unavailable. Select the summary above and copy it manually." : ""}</p>
  </div>;
}

// The key tracks the exact payload. Changing the chart discards any previous export status.
function ChartDownloads({ chart }: { chart: Chart }) {
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const [pending, setPending] = useState(false);
  const [message, report] = useState("");
  async function download(format: "svg" | "png") {
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    report("");
    try {
      const response = await fetch("/api/account/chart", {
        signal: controller.signal, method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, chart }),
      });
      if (!response.ok) return report((await response.json()).message);
      const file = await response.blob();
      if (controller.signal.aborted) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = chart.query.league + "-" + chart.query.table + "." + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch { if (!controller.signal.aborted) report("Export failed. Try again later."); }
    finally { setPending(false); }
  }

  return <>
    <div className="flex flex-wrap gap-2">
      <Button type="button" className="min-h-11" disabled={pending} variant="outline" onClick={() => download("svg")}>Export SVG</Button>
      <Button type="button" className="min-h-11" disabled={pending} variant="outline" onClick={() => download("png")}>Export PNG</Button>
    </div>
    <p role="status" className="text-sm">{pending ? "Preparing download…" : message}</p>
  </>;
}

type Props = { rows: Row[]; query: Query; paid: boolean; list?: boolean };
export default function ChartStudio({ rows, query, paid, list = false }: Props) {
  const choices = useMemo(() => axes(rows), [rows]);
  const initial = { x: choices[0], y: choices[1], xUnit: "", yUnit: "", mode: "scatter", overlay: false };
  const [settings, change] = useState(initial);
  const { x, y, xUnit, yUnit, mode, overlay } = settings;
  if (choices.length < 2) return <p className="text-sm text-muted-foreground">Chart studio needs rows with two numeric columns.</p>;
  const { seasons, canCompare, points, sources, excluded } = chartCoverage(rows, x, y, paid, overlay);
  const chart = chartSchema.safeParse({ query, x, y, xUnit, yUnit, mode, points });
  const summary = chart.success ? chartSummary(chart.data, rows.length, list) : "";
  const conflicts = mode === "trend" && x !== y ? trendConflicts(points, sources) : [];
  const issue = x === y ? "Choose two different columns." : !points.length ? "No matching numeric pairs." :
    conflicts.length ? "Trend lines need one value per X within each series." :
    !chart.success ? "Check the chart settings and query limit." : null;

  function axisFields(axis: "x" | "y") {
    const unit = axis === "x" ? "xUnit" : "yUnit";
    return <>
      <label className="grid min-w-0 gap-1">{axis.toUpperCase()} column
        <select className={field} value={settings[axis]}
          onChange={e => change({ ...settings, [axis]: e.target.value, [unit]: "", overlay: false })}>
          {choices.map(k => <option key={k} value={k}>{columnLabel(k)}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1">{axis.toUpperCase()} unit
        <input className={field} value={settings[unit]} maxLength={24}
          onChange={e => change({ ...settings, [unit]: e.target.value })} />
      </label>
    </>;
  }

  return <details className="min-w-0 space-y-3 rounded-lg border px-4 pb-3 [overflow-wrap:anywhere]">
    <summary className="min-h-11 cursor-pointer pt-3 pb-1 font-semibold">Chart studio</summary>
    <p className="text-sm text-muted-foreground">Uses {list ? "matching list rows" : "all returned rows"} before table search or sorting. Unit labels keep the original values.</p>
    <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
      <label className="grid min-w-0 gap-1 sm:col-span-2 lg:col-span-1">Chart
        <select className={field} value={mode} onChange={e => change({ ...settings, mode: e.target.value })}>
          <option value="scatter">Scatter</option><option value="trend">Trend</option>
        </select>
      </label>
      {axisFields("x")}
      {axisFields("y")}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Button type="button" variant="outline" className="min-h-11" onClick={() =>
        change({ ...settings, x: y, y: x, xUnit: yUnit, yUnit: xUnit })}>Swap axes</Button>
      <Button type="button" variant="outline" className="min-h-11" onClick={() => {
        change(initial);
      }}>Reset chart</Button>
      {paid && (canCompare ?
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={overlay} onChange={e => change({ ...settings, overlay: e.target.checked })} />
          Overlay seasons · {seasons} available
        </label> :
        <p className="text-sm">{seasons > ALL_PAIRS_CAP ? seasons + " seasons found. Narrow the query to compare up to three." :
          "Return two or three seasons with numeric pairs to compare them."}</p>)}
    </div>
    {x !== y && <div className="rounded-md bg-muted p-3 text-sm tabular-nums">
      <p role="status"><strong>{points.length} of {rows.length} {list ? "matching list rows" : "returned rows"}</strong> have usable pairs{overlay && canCompare ? " and valid seasons" : ""}.</p>
      {points.length < rows.length && <details>
        <summary className="cursor-pointer py-3 font-semibold">Excluded rows · {rows.length - points.length}</summary>
        <p>Missing or invalid values by {list ? "list position" : "original row number"}. Coordinates are checked before season.</p>
        {Object.entries(excluded).map(([reason, numbers]) => numbers.length > 0 &&
          <p key={reason}>{reason} ({numbers.length}) · {numbers.join(", ")}</p>)}
      </details>}
    </div>}
    {issue || !chart.success ? <div className="space-y-2 text-sm">
      <p role="status">{issue}</p>
      {conflicts.length > 0 && <>
        <ul className="max-h-44 overflow-auto" tabIndex={0} aria-label="Repeated X values">
          {conflicts.map(group => <li key={group.season + "/" + group.x}>
            {group.season ?? "Single series"} · X = {group.x} · {list ? "List positions" : "Source rows"} {group.rows.join(", ")}
          </li>)}
        </ul>
        <Button type="button" className="min-h-11" variant="outline"
          onClick={() => change({ ...settings, mode: "scatter" })}>Use scatter</Button>
      </>}
    </div> : <>
      <div className="overflow-x-auto rounded-md border" role="region" aria-label="Chart preview" tabIndex={0}>
        <Image unoptimized src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(chartSvg(chart.data))}
          alt={y + " by " + x + ". Values summarized below."} width={900} height={530}
          className="h-auto min-w-[600px] w-full" />
      </div>
      <Summary key={summary} text={summary} />
      {paid && <ChartBrandEditor chart={chart.data} />}
      {paid ? <ChartDownloads key={JSON.stringify(chart.data)} chart={chart.data} /> : <p className="text-sm">Hobby adds season overlays and chart exports in SVG and PNG.</p>}
    </>}
  </details>;
}
