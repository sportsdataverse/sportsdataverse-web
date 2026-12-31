"use client";

import Image from "next/image";
import { useState } from "react";
import { chartSvg, pointRows, rights, seasonCaption, type Chart, type ChartLook } from "@lib/chartStudio";
import type { Row } from "@lib/workspaceQuery";
import ChartDownloads from "./ChartDownloads";

const field = "min-h-11 min-w-0 rounded-md border bg-background px-3 text-base";
type Props = { rows: Row[]; sources: number[]; chart: Chart; paid: boolean; summary: string; exclusions: string };

export default function ChartReview({ rows, sources, chart, paid, summary, exclusions }: Props) {
  const [selected, select] = useState(0);
  const [theme, setTheme] = useState<ChartLook["theme"]>("light");
  const [font, setFont] = useState<ChartLook["font"]>("sans-serif");
  const [width, resize] = useState<ChartLook["width"]>(1500);
  const [failed, fail] = useState(false);
  const look = { theme, font, width, season:seasonCaption(rows,sources), exclusions };
  const plotted = pointRows(chart,rows,sources);
  const point = plotted[selected];
  const readout = (p: typeof point) => [
    "Row " + p.source, p.team, p.rank && "Rank " + p.rank, p.season, "X " + p.x, "Y " + p.y,
  ].filter(Boolean).join(" · ");

  const preview = (compact = false) => "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(chartSvg(chart,undefined,look,selected,compact));
  return <div className="min-w-0 space-y-3 text-sm">
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid min-w-0 gap-1">Plot background
        <select value={theme} className={field} onChange={e => setTheme(e.target.value as ChartLook["theme"])}>
          <option value="light">Light</option><option value="dark">Dark</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1">Plot font
        <select value={font} className={field} onChange={e => setFont(e.target.value as ChartLook["font"])}>
          <option value="sans-serif">Sans serif</option><option value="serif">Serif</option>
          <option value="monospace">Monospace</option>
        </select>
      </label>
      {paid && <label className="grid min-w-0 gap-1">Image size
        <select className={field} value={width} onChange={e => resize(Number(e.target.value) as ChartLook["width"])}>
          <option value="1500">Report · 1500 × 1000</option><option value="1920">Slide · 1920 × 1280</option>
        </select>
      </label>}
    </div>
    {failed ? <p role="status">Preview unavailable. Review the plotted values below.</p> :
      <picture>
        <source media="(max-width: 639px)" srcSet={preview(true)}/>
        <Image unoptimized src={preview()}
        alt={chart.y + " by " + chart.x + ". Values in the plotted rows table."} onError={() => fail(true)}
        width={width} height={width * 2/3} className="h-auto w-full rounded-md border"/>
      </picture>}
    <label className="grid gap-1">Review squares in source order
      <input className="min-h-11 w-full" type="range" min={1} max={plotted.length} value={selected+1}
        disabled={plotted.length === 1} onChange={e => select(+e.target.value-1)} />
    </label>
    <p role="status" className="rounded-md bg-muted p-3 tabular-nums">
      Point {selected+1} of {plotted.length} · {readout(point)}
    </p>
    <details open={failed || undefined}>
      <summary className="min-h-11 cursor-pointer py-3 font-semibold">Plotted rows · {plotted.length}</summary>
      <div className="max-h-80 overflow-y-auto" role="region" tabIndex={0} aria-label="Plotted rows">
        <table className="w-full table-fixed text-left tabular-nums">
          <caption>Choose a row to highlight its square. The selection outline only appears in the preview.</caption>
          <thead><tr><th scope="col" className="w-1/2">Source row</th><th scope="col">X</th><th scope="col">Y</th></tr></thead>
          <tbody>{plotted.map((p,i) => <tr key={p.source} className={"border-t " + (selected === i ? "bg-muted" : "")}>
            <th scope="row" className="pr-2">
              <button type="button" tabIndex={selected === i ? 0 : -1} className="min-h-11 w-full text-left text-primary underline"
                onClick={() => select(i)} aria-pressed={selected===i}
                onKeyDown={e=>{
                  const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
                  if (!step) return;
                  e.preventDefault();
                  const next = e.currentTarget.closest("tr");
                  const sibling = step > 0 ? next?.nextElementSibling : next?.previousElementSibling;
                  if (sibling) { select(i+step); sibling.querySelector("button")?.focus(); }
                }}>
                {p.source} {p.team}{p.rank && " · Rank " + p.rank}{p.season && " · " + p.season}
              </button>
            </th>
            <td>{p.x}</td><td>{p.y}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>
    <p>{rights}</p>
    {paid ? <ChartDownloads key={JSON.stringify([look,chart,plotted])} chart={chart} look={look} plotted={plotted} summary={summary}/>
      : <p>Hobby adds season overlays and chart exports in SVG and PNG.</p>}
  </div>;
}
