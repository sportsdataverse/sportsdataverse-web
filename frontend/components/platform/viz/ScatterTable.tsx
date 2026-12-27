"use client";

import { defineTable } from "@sportsdataverse/sdvtables";
import { useTable } from "@sportsdataverse/sdvtables/react";
import { formatValue } from "@lib/platform/trends";
import type { ScatterPoint } from "@lib/platform/viz/scatterMath";

type Props = {
  points: readonly ScatterPoint[];
  x: string;
  y: string;
  team: boolean;
  caption: string;
};

// Keep every point in the accessible table, with its raw coordinates
// alongside the formatted values, even after sorting.
export default function ScatterTable({ points, x, y, team, caption }: Props) {
  const spec = defineTable<ScatterPoint>().columns(c => [
    c.text("label", { label: "Name", compare: (a, b) => a.localeCompare(b) }),
    ...(team ? [c.text("team", { label: "Team" })] : []),
    c.num("x", { label: x }), c.num("y", { label: y }),
  ]).build();
  const { table, snapshot } = useTable(spec, points, {
    pageSize: Infinity, sort: { col: "label", dir: "asc" },
  });
  const sort = snapshot.state.sort;
  return <div className="mt-3 max-h-96 overflow-auto rounded-md border border-border">
    <table data-testid="scatter-table" className="w-full font-inter text-sm">
      <caption className="sr-only">{caption}</caption>
      <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
        <tr>{spec.columns.map(({ key, label }) => {
          const dir = sort?.col === key ? sort.dir : null;
          return <th key={key} scope="col" aria-sort={dir === "asc" ? "ascending" : dir ? "descending" : undefined}
            className={`px-3 py-1.5 font-medium ${key === "x" || key === "y" ? "text-right" : ""}`}>
            <button type="button" onClick={() => table.setSort(key, dir === "asc" ? "desc" : "asc")}>
              {label}<span aria-hidden="true">{dir === "asc" ? " ↑" : dir ? " ↓" : " ↕"}</span>
            </button>
          </th>;
        })}</tr>
      </thead>
      <tbody>{snapshot.rows.map((p, i) => (
        <tr key={i} className="border-t border-border">
          <td className="px-3 py-1">{p.label}</td>
          {team && <td className="px-3 py-1 text-muted-foreground">{p.team}</td>}
          {[p.x, p.y].map((value, j) => (
            <td key={j} className="px-3 py-1 text-right font-mono text-xs tabular-nums" data-value={value}>
              {formatValue(value)}
            </td>
          ))}
        </tr>
      ))}</tbody>
    </table>
  </div>;
}
