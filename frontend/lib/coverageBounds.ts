import type { VisibleRow, Cell } from "./coverageView.ts";

/** Bounds for the union of missing rows given only column totals. */
export function coverageBounds(visible: VisibleRow[]) {
  const groups = new Map<string, { row: VisibleRow; cell: Cell }[]>();
  for (const row of visible) for (const cell of row.cells) {
    const key = row.slug + "/" + cell.year;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ row, cell });
  }
  return [...groups.values()].map(entries => {
    const [{ row, cell }] = entries;
    const rows = cell.total;
    const missing = entries.flatMap(e => e.cell.missing === null ? [] : [e.cell.missing]);
    const unknown = entries.filter(e => e.cell.missing === null).map(e => e.row.field);
    const verified = rows !== null && !unknown.length;
    const min = verified ? Math.max(...missing) : null;
    const max = verified ? Math.min(rows, missing.reduce((a, b) => a + b, 0)) : null;
    return {
      dataset: row.slug, league: row.league, title: row.title, season: cell.year, rows,
      fields: entries.map(e => e.row.field).join(", "), unknown_fields: unknown.join(", "),
      min_gaps: min, max_gaps: max,
      min_complete: rows !== null && max !== null ? rows - max : null,
      max_complete: rows !== null && min !== null ? rows - min : null,
      largest_fields: min ? entries.filter(e => e.cell.missing === min).map(e => e.row.field).join(", ") : "",
      attribution: "ESPN via SportsDataverse", license: "https://creativecommons.org/licenses/by/4.0/",
    };
  });
}
