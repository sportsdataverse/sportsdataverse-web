"use client";

import { squarePath } from "@sportsdataverse/sdvplot/bins";
import type { Plot } from "@lib/history/read";

export default function HistoryPlot({ plot }: { plot: Plot }) {
  const xs = plot.points.map(p => p.x);
  const ys = plot.points.flatMap(p => p.y === null ? [] : [p.y]);
  if (!ys.length) return <p>No measured values for this plot.</p>;
  const left = Math.min(...xs), right = Math.max(...xs);
  const bottom = plot.probability ? 0 : Math.min(...ys), top = plot.probability ? 100 : Math.max(...ys);
  const x = (n: number) => 78 + 630 * (left === right ? 0.5 : (n - left) / (right - left));
  const y = (n: number) => 216 - 185 * (bottom === top ? 0.5 : (n - bottom) / (top - bottom));
  return <figure className="rounded-lg border bg-card p-3">
    <figcaption className="font-medium">{plot.label}</figcaption>
    <svg role="img" aria-label={plot.label} viewBox="0 0 755 270" className="w-full">
      <g fill="currentColor" fontSize="13">
        <text x={78} y={15}>{plot.y}</text>
        <text x={390} y={259} textAnchor="middle">{plot.x}</text>
        {[...new Set([left, right])].map(v => <text key={v} x={x(v)} y={238} textAnchor="middle">{v}</text>)}
        {[...new Set([bottom, (bottom + top) / 2, top])].map(v => <g key={v}>
          <path d={`M78,${y(v)}H708`} stroke="currentColor" opacity={0.2} />
          <text x={68} y={y(v) + 4} textAnchor="end">{+v.toPrecision(4)}</text>
        </g>)}
      </g>
      {plot.points.map((p, i) => p.event && <path key={i} d={`M${x(p.x)},24V217`} stroke="#d97706" strokeWidth={2} strokeDasharray="6 4">
        <title>{p.x} · {p.event}</title>
      </path>)}
      {plot.connect && plot.points.map((p, i) => {
        const previous = plot.points[i - 1];
        if (p.y === null || !previous || previous.y === null || p.x !== previous.x + 1) return null;
        return <line key={i} x1={x(previous.x)} y1={y(previous.y)} x2={x(p.x)} y2={y(p.y)}
          stroke="var(--chart-1, currentColor)" strokeWidth={2} />;
      })}
      {plot.points.map((p, i) => p.y === null
        ? <path key={i} d={`M${x(p.x)},32V217`} stroke="currentColor" strokeDasharray="2 4" opacity={0.45}><title>{p.name} · missing</title></path>
        : <path key={i} fill="var(--chart-1, currentColor)" transform={`translate(${x(p.x)},${y(p.y)})`} d={squarePath(xs.length > 100 ? 4 : 9)}>
          <title>{p.name} · {p.x}, {p.y}</title>
        </path>)}
    </svg>
  </figure>;
}
