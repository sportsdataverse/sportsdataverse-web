"use client";

import Image from "next/image";
import ChartBrandEditor from "./ChartBrandEditor";
import { useState } from "react";
import { Button } from "@components/ui/button";
import { axes, chartPoints, chartSchema, chartSvg, repeatedX } from "@lib/chartStudio";
import type { Query, Row } from "@lib/workspaceQuery";

const field = "min-w-0 rounded-md border bg-background px-3 py-2 text-sm";

export default function ChartStudio({ rows, query, paid }: { rows: Row[]; query: Query; paid: boolean }) {
  const choices = axes(rows);
  const [x, setX] = useState(choices[0]);
  const [y, setY] = useState(choices[1]);
  const [xUnit, setXUnit] = useState("");
  const [yUnit, setYUnit] = useState("");
  const [mode, setMode] = useState("scatter");
  const [overlay, setOverlay] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, report] = useState("");
  if (choices.length < 2) return <p className="text-sm text-muted-foreground">Chart studio needs rows with two numeric columns.</p>;
  const seasons = new Set(chartPoints(rows, x, y, true).map(p => p.season));
  const compare = paid && overlay && seasons.size > 1;
  const points = chartPoints(rows, x, y, compare);
  const chart = chartSchema.safeParse({ query, x, y, xUnit, yUnit, mode, points });
  const repeated = repeatedX(points);
  const issue = x === y ? "Choose two different columns." : !points.length ? "No matching numeric pairs." :
    mode === "trend" && repeated ? "Trend lines need one value per X within each series. Narrow the query or use Scatter." :
    !chart.success ? "Narrow the results to at most three seasons or turn off the overlay." : null;

  async function download(format: "svg" | "png") {
    if (!paid || !chart.success || issue) return;
    setPending(true);
    report("");
    try {
      const response = await fetch("/api/account/chart", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ format, chart: chart.data }),
      });
      if (!response.ok) return report((await response.json()).message);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await response.blob());
      link.download = query.league + "-" + query.table + "." + format;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch { report("Export failed. Try again later."); }
    finally { setPending(false); }
  }

  return <details className="space-y-3 rounded-lg border p-4">
    <summary className="cursor-pointer font-semibold">Chart studio</summary>
    <p className="text-sm text-muted-foreground">Plots all returned rows with numeric pairs, including rows hidden by table search. Unit labels keep the original values.</p>
    <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
      <label className="grid gap-1">Chart
        <select className={field} value={mode} onChange={e => setMode(e.target.value)}>
          <option value="scatter">Scatter</option><option value="trend">Trend</option>
        </select>
      </label>
      <label className="grid gap-1">X column<select className={field} value={x} onChange={e => { setX(e.target.value); setXUnit(""); }}>
        {choices.map(k => <option key={k}>{k}</option>)}
      </select></label>
      <label className="grid gap-1">X unit<input className={field} value={xUnit} maxLength={24} onChange={e => setXUnit(e.target.value)} /></label>
      <label className="grid gap-1">Y column<select className={field} value={y} onChange={e => { setY(e.target.value); setYUnit(""); }}>
        {choices.map(k => <option key={k}>{k}</option>)}
      </select></label>
      <label className="grid gap-1">Y unit<input className={field} value={yUnit} maxLength={24} onChange={e => setYUnit(e.target.value)} /></label>
    </div>
    {paid && (seasons.size > 1 ?
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={overlay}
        onChange={e => setOverlay(e.target.checked)} />Overlay seasons · up to three</label> :
      <p className="text-sm">Return two or three seasons in the season column to compare them.</p>)}
    {issue || !chart.success ? <p role="status">{issue}</p> : <>
      <div className="overflow-x-auto rounded-md border">
        <Image unoptimized src={"data:image/svg+xml;charset=utf-8," + encodeURIComponent(chartSvg(chart.data))}
          alt={y + " by " + x + ". Source values in the results table above."} width={900} height={530}
          className="h-auto min-w-[600px] w-full" />
      </div>
      {points.length < rows.length && <p className="text-sm">{rows.length - points.length} rows excluded for missing or invalid coordinates{compare ? " or seasons" : ""}.</p>}
      {paid && <ChartBrandEditor chart={chart.data} />}
      {paid ? <div className="flex gap-2">
        <Button disabled={pending} variant="outline" onClick={() => download("svg")}>Export SVG</Button>
        <Button disabled={pending} variant="outline" onClick={() => download("png")}>Export PNG</Button>
      </div> : <p className="text-sm">Hobby adds season overlays and chart exports in SVG and PNG.</p>}
    </>}
    <p role="status" className="text-sm">{message}</p>
  </details>;
}
