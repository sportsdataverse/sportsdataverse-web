import { csvLimits, type parseCsv } from "./csvProfile.ts";
import { csvCell } from "./workspaceQuery.ts";
import { measureParts, type Dimension } from "./measureParts.ts";

type Sheet = ReturnType<typeof parseCsv>;
export type Role = "Keep" | "Measure" | "Omit";
export type ReshapeOptions = {
  dimension?: Dimension;
  roles: Role[];
  metric: string;
  value: string;
  marker: string;
  drop: boolean;
  trace: boolean;
  byField: boolean;
  alphabetical: boolean;
};

export const sampleWide = "id,team,points_2024,points_2025,points_2026\n001,North,84,NA,91\n002,South,90,88,\n003,West,79,80,0";

export function defaultRoles(sheet: Sheet): Role[] {
  return sheet.headers.map((_, i) => i === 0 && sheet.headers.length > 1 ? "Keep" : "Measure");
}

const missing = (v: string, marker: string) => !v.trim() || v === marker;

// Keep literal apostrophe-prefixed formulas distinct from protected cells.
const protect = (s: string) => /^'+[\s\p{Cc}]*[=+@-]/u.test(s) ? "'" + s : s;
const protectedLength = (s: string) => s.length + Number(/^'*[\s\p{Cc}]*[=+@-]/u.test(s));

export function reshapePlan(sheet: Sheet, options: ReshapeOptions) {
  const { roles, trace, drop, marker } = options;
  const keep: number[] = [], measures: number[] = [];
  sheet.headers.forEach((_, i) => {
    if (roles[i] === "Keep") keep.push(i);
    if (roles[i] === "Measure") measures.push(i);
  });
  if (options.alphabetical) measures.sort((a, b) => sheet.headers[a].localeCompare(sheet.headers[b], "en"));
  const { dimension } = options;
  const names = [...keep.map(i => sheet.headers[i]), options.metric.trim()];
  if (dimension) {
    names.push(dimension.name.trim());
    if (dimension.original) names.push("source_measure");
  }
  names.push(options.value.trim());
  if (trace) names.unshift("source_row");
  const warnings: string[] = [];
  if (!measures.length) warnings.push("Choose at least one measure.");
  if (names.some(name => !name || /[\r\n\t\0]/.test(name) || protectedLength(name) > 120))
    warnings.push("Use nonblank single-line output headers up to 120 characters after formula protection.");
  if (new Set(names).size !== names.length)
    warnings.push("Give every output column a different name, including identifiers and source_row.");
  const fields = measures.map(index => ({
    index, blanks: sheet.rows.reduce((n, row) => n + Number(missing(row[index], marker)), 0),
    labels: measureParts(sheet.headers[index],dimension),
  }));
  const invalid = fields.filter(f => !f.labels.length);
  if (invalid.length) warnings.push("Cannot split these columns into two nonblank parts: " +
    invalid.map(f => f.index + 1).join(", ") + ". Change the separator or reassign these fields.");
  const gaps = fields.reduce((n, field) => n + field.blanks, 0);
  const total = sheet.rows.length * measures.length;
  const rows = total - (drop ? gaps : 0);
  if (total && !rows) warnings.push("No values remain. Keep missing entries or change measures.");
  if (rows > csvLimits.rows) warnings.push("Reduce the number of measures to stay within 20,000 rows.");
  if (names.length > csvLimits.columns) warnings.push("Omit fields to stay within 100 columns.");
  if (rows * names.length > csvLimits.cells) warnings.push("Reduce identifiers or measures to stay within 200,000 cells.");
  return { names, keep, fields, rows, gaps, warnings };
}

type Entry = { source: number; column: number };
function* entries(count: number, fields: { index: number }[], byField: boolean): Generator<Entry> {
  if (byField) {
    for (const { index } of fields) for (let i = 0; i < count; i++) yield { source: i, column: index };
  } else {
    for (let i = 0; i < count; i++) for (const { index } of fields) yield { source: i, column: index };
  }
}

export function reshapeCsv(sheet: Sheet, options: ReshapeOptions) {
  const { names, keep, fields, warnings } = reshapePlan(sheet, options);
  if (warnings.length) return { error: warnings.join(" ") };
  const encoder = new TextEncoder();
  const lines = [names.map(s => csvCell(protect(s))).join(",")];
  let bytes = encoder.encode(lines[0]).length;
  const records: Entry[] = [];
  // Avoid materializing a wide row for every measure before testing output size.
  for (const { source, column } of entries(sheet.rows.length, fields, options.byField)) {
    const row = sheet.rows[source];
    const value = row[column];
    if (options.drop && missing(value, options.marker)) continue;
    const values = [...keep.map(i => row[i]), ...measureParts(sheet.headers[column],options.dimension), value];
    if (options.trace) values.unshift(String(source + 1));
    if (values.some(s => protectedLength(s) > 16384))
      return { error: "A protected value exceeds 16,384 characters. Shorten it or omit that field." };
    const line = values.map(s => csvCell(protect(s))).join(",");
    bytes += encoder.encode(line).length + 2;
    if (bytes > csvLimits.bytes)
      return { error: "The export exceeds 2 MiB. Omit identifiers or choose fewer measures." };
    lines.push(line);
    records.push({ source, column });
  }
  return { csv: lines.join("\r\n"), records, bytes, keep };
}
