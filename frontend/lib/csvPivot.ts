import { csvLimits } from "./csvProfile.ts";
import { groupRows, type Group, type Measure, type Sheet } from "./csvSummary.ts";
import { csvCell } from "./workspaceQuery.ts";

export type PivotOptions = {
  row: number; column: number; value: number; measure: Measure; marker: string;
  unique: boolean; strict: boolean; skip: boolean; zero: boolean; sorted: boolean;
};
export const examplePivot = "team,season,points\nBay,2025,90\nBay,2025,90\nBay,2025,96\nEast,2024,0\nEast,2025,NA\nWest,2024,88\n,2024,77";

// csvCell protects formula text. Also escape literal apostrophes in the same
// family so the protected row key cannot collide with another label.
function encode(text: string) {
  return csvCell(/^'+[\s\p{Cc}]*[=+@-]/u.test(text) ? "'" + text : text);
}

export function pivot(sheet: Sheet, settings: PivotOptions) {
  const { row, column, value, measure, marker, unique, skip, sorted } = settings;
  if (row === column) return { error: "Choose different row and column fields." };
  if (measure !== "Rows" && (value === column || value === row))
    return { error: "Choose a separate value field or count rows." };

  const missing = (s: string) => !s.trim() || s === marker;
  const skipped = sheet.rows.filter(cells => missing(cells[row]) || missing(cells[column])).length;
  if (skipped === sheet.rows.length) return { error: "No rows have both labels. Try another field or missing marker." };
  if (skipped && !skip) return { error: skipped + " rows lack labels. Allow skipping them or choose other fields." };
  // Exact duplicates have identical keys. Drop incomplete groups after grouping
  // to preserve the alignment with sheet.originals.
  const groups = groupRows(sheet, {
    group: row, split: column, field: value, marker, unique,
  }).filter(g => !missing(g.labels[0]) && !missing(g.labels[1]));

  const rows = new Map<string, Map<string, Group>>();
  const columns = new Set<string>();
  let collisions = 0, used = 0, missingValues = 0, other = 0;
  for (const g of groups) {
    const [a, b] = g.labels;
    if (!rows.has(a)) rows.set(a, new Map());
    rows.get(a)!.set(b, g);
    columns.add(b);
    if (g.Rows > 1) collisions++;
    used += g.Rows;
    missingValues += g.Missing;
    other += g.Other;
  }
  const rowNames = [...rows.keys()], labels = [...columns];
  if (sorted) { rowNames.sort(); labels.sort(); }
  if (labels.length >= csvLimits.columns) return { error: "Choose a field with at most 99 output column labels." };
  if (rowNames.length * (labels.length + 1) > csvLimits.cells)
    return { error: "Choose fewer labels to stay within 200,000 cells including row keys." };

  const headers = [sheet.headers[row], ...labels];
  if (headers.some(h => h !== h.trim() || /[\r\n\t]/.test(h) || h.length + Number(/^'*[\s\p{Cc}]*[=+@-]/u.test(h)) > 120))
    return { error: "Column labels must be trimmed, single-line text up to 120 characters after protection." };
  if (headers.slice(1).includes(headers[0])) return { error: "A column label matches the row field name. Rename one or swap axes." };
  if (rowNames.some(h => h.length >= 16384 && /^'*[\s\p{Cc}]*[=+@-]/u.test(h)))
    return { error: "A protected row label exceeds 16,384 characters." };
  const absent = rowNames.length * labels.length - groups.length;
  const stats = { used, skipped, removed: sheet.rows.length - skipped - used, collisions, missingValues, other, absent };
  const lines = [headers.map(encode).join(",")];
  const matrix = rowNames.map(key => {
    const cells = rows.get(key)!;
    const values = labels.map(name => {
      const group = cells.get(name);
      return group ? group[measure] : settings.zero ? 0 : null;
    });
    lines.push([encode(key), ...values.map(csvCell)].join(","));
    return { key, values, present: labels.map(name => cells.has(name)) };
  });
  const csv = lines.join("\r\n");
  const bytes = new TextEncoder().encode(csv).length;
  const blocked = settings.strict && collisions ? "Repeated pairs found. Allow aggregation or change the inputs."
    : bytes > csvLimits.bytes ? "Output exceeds 2 MiB. Choose fewer labels." : "";
  return { stats, labels, matrix, bytes, blocked, csv: blocked ? null : csv };
}


type Matrix = NonNullable<ReturnType<typeof pivot>["matrix"]>;
export function pivotChanges(matrix: Matrix, from: number, to: number, calculation: Measure) {
  if (from === to) return [];
  return matrix.map(({values,present},i) => {
    const baseline = present[from] ? values[from] : null;
    const comparison = present[to] ? values[to] : null;
    const change = comparison === null || baseline === null ? null : comparison - baseline;
    const ratio = baseline && change !== null ? change / Math.abs(baseline) * 100 : null;
    const status = !present[from] || !present[to] ? "Absent pair" : change === null ? "No result"
      : change > 0 ? "Increase" : change < 0 ? "Decrease" : "Unchanged";
    return { row: i+1, calculation, from_column: from+1, to_column: to+1, baseline, comparison, change,
      percent: ratio !== null && Number.isFinite(ratio) ? ratio : null, status };
  });
}
