import { defineTable } from "@sportsdataverse/sdvtables";
import { chartVar } from "./platform/chartTokens.ts";
import { displayCell, type Row } from "./workspaceQuery.ts";

// Use generated keys so arbitrary dataset labels are never DOM ids or engine keys.
type Cells = { [key: `c${number}`]: string | null; percentile: number | null; source: number };
const numericOrder = (a: string | null, b: string | null) => Number(a) - Number(b);

export function resultTable(rows: Row[], leaderboard = false, cited = false) {
  const labels = cited ? [...new Set(rows.flatMap(row => Object.keys(row)))] : Object.keys(rows[0] ?? {});
  if (!labels.length) return null;
  const columns = labels.map((label, i) => ({
    label, key: `c${i}` as const,
    numeric: rows.every(r => r[label] == null || typeof r[label] === "number"),
  }));
  const spec = defineTable<Cells>().columns(c => {
    const fields = columns.map(({ label, key, numeric }) => {
      if (leaderboard && label === "Percentile") {
        // The API sends percentiles in 0–100 units, including values below 1.
        return c.dataBar("percentile", {
          label, minValue: 0, maxValue: 100, textPosition: "above",
          numberFormat: { digits: 1 }, background: "var(--border)", fill: [chartVar("cat-1")], width: "9rem",
        });
      }
      // Preserve unrounded values, numeric IDs and leading zeroes in text fields.
      return c.text(key, {
        label, tooltip: true, align: numeric ? "right" : "left",
        compare: numeric ? numericOrder : undefined,
      });
    });
    // The response position follows each row through search and sorting.
    return cited ? [c.int("source", { label: "Source row" }), ...fields] : fields;
  }).build();
  const data = rows.map((row, index) => {
    const cells: Cells = { source: index + 1, percentile: leaderboard && typeof row.Percentile === "number" ? row.Percentile : null };
    for (const { label, key } of columns) {
      cells[key] = row[label] == null ? null : displayCell(row[label]);
    }
    return cells;
  });
  return { spec, rows: data };
}
