import { squarePath } from "@sportsdataverse/sdvplot/bins";
import type { Row } from "@lib/workspaceQuery";

// Compact horizontal dot plot. A square marks each value on the same scale.
export default function SquareSeries({ rows, metric, label }: { rows: Row[]; metric: string; label?: string }) {
  const points = rows.slice(0, 30).flatMap((row, i) => {
    const value = row[metric];
    if (typeof value !== "number" || !Number.isFinite(value)) return [];
    return [{ name: String(label && row[label] != null ? row[label] : "#" + (i + 1)), value }];
  });
  if (!points.length) return null;
  const min = Math.min(0, ...points.map(p => p.value));
  const max = Math.max(0, ...points.map(p => p.value));
  const x = (n: number) => 112 + (n - min) / (max - min || 1) * 252;
  return <figure className="max-w-xl">
    <figcaption className="text-sm font-semibold">{metric} · {rows.length > 30 ? "first 30 rows" : "returned rows"}</figcaption>
    <svg role="img" aria-label={metric + " in source order"} viewBox={"0 0 464 " + points.length * 24} width="100%">
      {points.map(({ name, value }, i) => <g key={i} transform={"translate(0 " + (12 + 24*i) + ")"}>
        <text x="0" y="5" fontSize="13" fill="currentColor">{name.slice(0, 13)}</text>
        <line x1={x(0)} x2={x(value)} stroke="currentColor" opacity=".26" strokeWidth="2" />
        <path d={squarePath(9)} transform={"translate(" + x(value) + " 0)"} fill="var(--series-color, #287ac8)" />
        <text x="462" y="5" textAnchor="end" fontSize="13" fill="currentColor">{String(value).length <= 12 ? value : value.toExponential(4)}</text>
      </g>)}
    </svg>
  </figure>;
}
