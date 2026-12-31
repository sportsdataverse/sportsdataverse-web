import { csvLimits, type parseCsv } from "./csvProfile.ts";
import { checkJoin, joinValues, type Contract, type Operation, type Plan } from "./joinPlan.ts";
import { csvCell } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
type Side = "left" | "right";
type Source = { left: number | null; right: number | null };
export type MergeOptions = {
  operation: Operation; contract: Contract; left: number[]; right: number[]; trace: boolean;
};
type Column = { side: Side; index: number; name: string };
const encoder = new TextEncoder();

export function mergeLimits(plan: Plan, settings: MergeOptions) {
  const { operation, contract, left, right, trace } = settings;
  const { warnings, rows } = checkJoin(plan, operation, contract, String(csvLimits.rows));
  const columns = left.length + right.length + (trace ? 2 : 0);
  if (!left.length && !right.length) warnings.push("Select at least one data column.");
  if (columns > csvLimits.columns) warnings.push("Choose at most 100 columns including source positions.");
  if (rows * columns > csvLimits.cells) warnings.push("Reduce the selection to 200,000 output cells or fewer.");
  return { rows, columns, warnings };
}

function fields(side: Side, sheet: Sheet, indexes: number[]): Column[] {
  // Side and ordinal keep colliding, formula-like and abbreviated names distinct.
  return indexes.map(index => {
    const prefix = (side === "left" ? "L" : "R") + (index + 1) + "_";
    const name = (prefix + sheet.headers[index]).slice(0, 120).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
    return { side, index, name };
  });
}

function keys(sheet: Sheet, fields: string[], marker: string) {
  const columns = fields.map(field => sheet.headers.indexOf(field));
  return sheet.rows.map(row => {
    const values = joinValues(row, columns, marker);
    return values ? JSON.stringify(values) : null;
  });
}

// Only enumerate pairs after the count check. Incomplete keys remain separate.
function* positions(left: Sheet, right: Sheet, plan: Plan, operation: Operation): Generator<Source> {
  const a = keys(left, plan.left.fields, plan.marker);
  const b = keys(right, plan.right.fields, plan.marker);
  const lookup = new Map<string, number[]>();
  b.forEach((key, i) => {
    if (key === null) return;
    const matches = lookup.get(key) ?? [];
    matches.push(i + 1);
    lookup.set(key, matches);
  });
  const seen = new Set<number>();
  for (const [i, key] of a.entries()) {
    const matched = key === null ? undefined : lookup.get(key);
    if (matched) {
      for (const row of matched) {
        seen.add(row);
        yield { left: i + 1, right: row };
      }
    } else if (operation === "Left" || operation === "Full") {
      yield { left: i + 1, right: null };
    }
  }
  if (operation === "Right" || operation === "Full") {
    for (let row = 1; row <= b.length; row++) if (!seen.has(row)) yield { left: null, right: row };
  }
}

export function outputCell(sheets: Record<Side, Sheet>, row: Source, column: Column) {
  const source = row[column.side];
  return source === null ? null : sheets[column.side].rows[source - 1][column.index];
}

export function mergeCsv(sheets: Record<Side, Sheet>, plan: Plan, settings: MergeOptions) {
  const { warnings, rows } = mergeLimits(plan, settings);
  if (warnings.length) return { error: warnings.join(" ") };
  const { left, right } = sheets;
  const columns = [...fields("left", left, settings.left), ...fields("right", right, settings.right)];
  const headers = columns.map(c => c.name);
  if (settings.trace) headers.unshift("left_row", "right_row");
  const lines = [headers.map(csvCell).join(",")];
  let bytes = encoder.encode(lines[0]).length;
  const sources: Source[] = [];
  for (const row of positions(left, right, plan, settings.operation)) {
    if (sources.length >= rows) return { error: "Output count differs from the estimate. Recheck the keys." };
    const cells = [];
    for (const column of columns) {
      const value = outputCell(sheets, row, column);
      const serialized = csvCell(value);
      if (value?.length === 16384 && serialized.startsWith("\"'") && !value.startsWith("'"))
        return { error: "A protected text cell exceeds 16,384 characters. Omit that field or shorten the value." };
      cells.push(serialized);
    }
    if (settings.trace) cells.unshift(csvCell(row.left), csvCell(row.right));
    const line = cells.join(",");
    // Count escaped UTF-8 plus CRLF incrementally. Repeated large values can
    // exceed the byte limit even when row and column counts are small.
    bytes += encoder.encode(line).length + 2;
    if (bytes > csvLimits.bytes) return { error: "Output exceeds 2 MiB. Select fewer fields or use smaller inputs." };
    lines.push(line);
    sources.push(row);
  }
  if (sources.length !== rows) return { error: "Output count differs from the estimate. Recheck the keys." };
  return { sources, columns, bytes, csv: lines.join("\r\n") };
}


export const usageKinds = ["Repeated", "Matched once", "Unmatched", "Excluded"] as const;

export function mergeUsage(sources: Source[], side: Side, inputSize: number) {
  const outputs = Array.from({length: inputSize}, () => [] as number[]);
  let missing = 0;
  sources.forEach((source, i) => {
    const row = source[side];
    if (row === null) missing++;
    else outputs[row-1].push(i+1);
  });
  const rows = outputs.map((positions,i) => {
    const first = positions[0];
    const kind = positions.length > 1 ? usageKinds[0] : !positions.length ? usageKinds[3]
      : sources[first-1][side === "left" ? "right" : "left"] === null ? usageKinds[2] : usageKinds[1];
    return { side, source_row: i+1, kind, uses: positions.length,
      first_output: first ?? null, last_output: positions.at(-1) ?? null };
  });
  const used = rows.filter(r => r.uses > 0).length;
  return { rows, used, missing, extra: sources.length - used - missing };
}
