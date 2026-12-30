import { csvLimits, type parseCsv } from "./csvProfile.ts";
import { csvCell } from "./workspaceQuery.ts";

type FileId = "left" | "right";
type Sheets = Record<FileId, ReturnType<typeof parseCsv>>;
type Field = { name: string; left: number; right: number };
type Source = { file: FileId; row: number };
type Entry = Source & { output: number | null; first?: Source };
export type StackOptions = {
  schema: "Exact" | "Union" | "Shared";
  omit: string[];
  reverse: boolean;
  file: boolean;
  trace: boolean;
  repeats: "Keep all" | "Keep first" | "Require unique";
};

export const sampleStack: [string, string] = [
  "id,team,score,city\n001,North,84,Dover\n002,South,78,\n002,South,78,",
  "team,score,id,coach\nSouth,78,002,\nWest,91,003,Morgan\nNorth,84,001,Ari",
];

// csvCell already protects raw formulas. Escape the literal apostrophe family
// as well so protected headers and data cannot become indistinguishable.
function encode(text: string, limit: number) {
  if (text.length >= limit && /^'*[\s\p{Cc}]*[=+@-]/u.test(text)) return null;
  return csvCell(/^'+[\s\p{Cc}]*[=+@-]/u.test(text) ? "'" + text : text);
}

export function stackPlan({ left, right }: Sheets, options: StackOptions) {
  const names = [...new Set([...left.headers, ...right.headers])];
  const columns = names.map(name => ({ name, left: left.headers.indexOf(name), right: right.headers.indexOf(name) }));
  const shared = columns.filter(f => f.left >= 0 && f.right >= 0);
  const selectable = options.schema === "Shared" ? shared : columns;
  const fields = selectable.filter(f => !options.omit.includes(f.name));
  const headers = fields.map(f => f.name);
  if (options.trace) headers.unshift("source_row");
  if (options.file) headers.unshift("source_file");
  const warnings: string[] = [];
  if (options.schema === "Exact" && shared.length !== columns.length)
    warnings.push("The headers differ. Use all fields or only shared fields to continue.");
  if (!fields.length) warnings.push("Select at least one data field.");
  if (new Set(headers).size !== headers.length)
    warnings.push("A source column already exists. Omit the conflicting field or turn off that source column.");
  if (headers.some(h => encode(h, 120) === null))
    warnings.push("A protected header exceeds 120 characters. Omit it or shorten it in the file.");
  if (headers.length > csvLimits.columns) warnings.push("Choose at most 100 columns including source columns.");
  const count = left.rows.length + right.rows.length;
  if (count * headers.length > 2 * csvLimits.cells)
    warnings.push("Choose fewer fields or rows to review at most 400,000 cells before removing repeats.");
  return { columns, shared, selectable, fields, headers, count, warnings };
}

export function stackCell(sheets: Sheets, source: Source, field: Field) {
  const index = field[source.file];
  return index < 0 ? null : sheets[source.file].rows[source.row - 1][index];
}

function serialize(sheets: Sheets, fields: Field[], headers: string[], records: Entry[], options: StackOptions) {
  const encoder = new TextEncoder();
  const lines = [headers.map(h => encode(h, 120)).join(",")];
  let bytes = encoder.encode(lines[0]).length;
  for (const entry of records) {
    if (!entry.output) continue;
    const cells = fields.map(f => encode(stackCell(sheets, entry, f) ?? "", 16384));
    if (cells.includes(null)) return { error: "A protected cell exceeds 16,384 characters. Shorten it or omit that field." };
    if (options.trace) cells.unshift(csvCell(entry.row));
    if (options.file) cells.unshift(csvCell(entry.file));
    const line = cells.join(",");
    bytes += encoder.encode(line).length + 2;
    if (bytes > csvLimits.bytes) return { error: "Output exceeds 2 MiB. Omit fields or use smaller inputs." };
    lines.push(line);
  }
  return { csv: lines.join("\r\n"), bytes };
}

type StackResult = {
  fields: Field[]; records: Entry[];
  kept: number; within: number; across: number;
} & ({ error: string; csv?: never; bytes?: never } | { error?: never; csv: string; bytes: number });

export function stackCsv(sheets: Sheets, options: StackOptions): StackResult {
  const { fields, headers, warnings } = stackPlan(sheets, options);
  if (warnings.length) return { error: warnings.join(" "), fields, records: [], kept: 0, within: 0, across: 0 };
  const seen = new Map<string, Source>();
  const records: Entry[] = [];
  const order: FileId[] = options.reverse ? ["right", "left"] : ["left", "right"];
  let kept = 0, within = 0, across = 0;
  for (const file of order) {
    for (let row = 1; row <= sheets[file].rows.length; row++) {
      const source = { file, row };
      // Missing columns become empty CSV cells, so they also compare as empty.
      const key = JSON.stringify(fields.map(f => stackCell(sheets, source, f) ?? ""));
      const first = seen.get(key);
      if (!first) seen.set(key, source);
      else if (first.file === file) within++;
      else across++;
      const output = first && options.repeats === "Keep first" ? null : ++kept;
      records.push({ ...source, first, output });
    }
  }
  const report = { fields, records, kept, within, across };
  if (options.repeats === "Require unique" && within + across)
    return { ...report, error: "Repeated records found. Review the matches and choose a repeat policy." };
  if (kept > csvLimits.rows || kept * headers.length > csvLimits.cells)
    return { ...report, error: "Output exceeds 20,000 rows or 200,000 cells. Reduce the selection or remove repeats." };
  return { ...report, ...serialize(sheets, fields, headers, records, options) };
}
