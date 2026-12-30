import { csv } from "./workspaceQuery.ts";

export const csvLimits = { bytes: 2 * 1024 * 1024, rows: 20000, columns: 100, cells: 200000 };
export const practiceCsv = "id,team,score\n001,North,88\n002,South,92\n003,East,\n004,West,NA\n002,South,92";
export const markers = ["", "NA", "NULL", "N/A"];

export class ProfileIssue extends Error {}

export async function readCsv(file: File) {
  if (!/\.csv$/i.test(file.name) || !file.size || file.size > csvLimits.bytes)
    throw new ProfileIssue("Choose a nonempty .csv file of at most 2 MiB.");
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ProfileIssue("Save the file as UTF-8 before inspecting it.");
  }
}

// Quoted newlines belong to their cell. Count logical records rather than
// physical lines, and never construct an object keyed by untrusted headers.
export function parseCsv(text: string) {
  if (text.includes("\0")) throw new ProfileIssue("Choose a UTF-8 text CSV.");
  const rows: string[][] = [];
  let headers: string[] = [];
  let row: string[] = [], value = "", quoted = false, closed = false;
  function field() {
    if (row.length >= csvLimits.columns) throw new ProfileIssue("Choose up to 100 columns.");
    row.push(value);
    value = "";
    closed = false;
  }
  function record() {
    field();
    if (!headers.length) {
      headers = row.map(name => name.trim());
      if (headers.some(name => !name || name.length > 120 || /[\r\n\t]/.test(name)) ||
        new Set(headers).size !== headers.length)
        throw new ProfileIssue("Use distinct, nonblank single-line headers of up to 120 characters.");
    } else {
      if (row.length !== headers.length)
        throw new ProfileIssue("Data row " + (rows.length + 1) + " has " + row.length + " cells. Expected " + headers.length + ".");
      rows.push(row);
      if (rows.length > csvLimits.rows || rows.length * headers.length > csvLimits.cells)
        throw new ProfileIssue("Choose a smaller CSV (20,000 rows and 200,000 data cells maximum).");
    }
    row = [];
  }
  for (let i = text.startsWith("\uFEFF") ? 1 : 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ",") field();
    else if (c === "\n" || c === "\r") {
      record();
      if (c === "\r" && text[i + 1] === "\n") i++;
    } else if (closed || (c === '"' && value)) throw new ProfileIssue("Check the quotes in record " + (rows.length + (headers.length ? 2 : 1)) + " including the header.");
    else if (c === '"') quoted = true;
    else value += c;
    if (value.length > 16384) throw new ProfileIssue("One cell exceeds 16,384 characters.");
  }
  if (quoted) throw new ProfileIssue("Close the final quoted field.");
  if (row.length || closed || value) record();
  if (!rows.length) throw new ProfileIssue("Include a header and at least one data row.");
  const seen = new Map<string, number>();
  const originals = rows.map((r, index) => {
    const key = JSON.stringify(r);
    const previous = seen.get(key);
    if (previous !== undefined) return previous;
    seen.set(key, index + 1);
    return null;
  });
  return { headers, rows, originals, duplicates: rows.length - seen.size };
}

type Sheet = ReturnType<typeof parseCsv>;

export function cellKind(raw: string, marker: string) {
  if (!raw.trim()) return "Blank";
  if (raw === marker) return "Null marker";
  if (/^(true|false)$/i.test(raw)) return "Boolean";
  // Preserve padded identifiers and unsafe integers as text.
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(raw)) {
    const n = Number(raw);
    if (Number.isFinite(n) && (!Number.isInteger(n) || Number.isSafeInteger(n))) return "Number";
  }
  return "Text";
}

export function profileColumn(sheet: Sheet, index: number, marker: string) {
  const first = new Map<string, number>();
  const types = new Set<string>();
  const values: number[] = [];
  let blank = 0, nulls = 0;
  const records = sheet.rows.map((row, i) => {
    const raw = row[index];
    const type = cellKind(raw, marker);
    const prior = first.get(raw) ?? null;
    if (type === "Blank") blank++;
    else if (type === "Null marker") nulls++;
    else {
      types.add(type);
      if (type === "Number") values.push(Number(raw));
      if (!prior) first.set(raw, i + 1);
    }
    return { source: i + 1, type, prior, duplicate: sheet.originals[i], raw };
  });
  values.sort((a, b) => a - b);
  const count = values.length, missing = blank + nulls;
  const summary = {
    field: sheet.headers[index], type: types.size ? [...types].join(" + ") : "Empty",
    rows: records.length, blank, nulls, missing, filled: records.length - missing,
    distinct: first.size, repeats: records.length - missing - first.size,
    unique: first.size === records.length, numeric: count,
    minimum: values[0] ?? null,
    median: count ? (values[Math.floor((count - 1) / 2)] + values[Math.floor(count / 2)]) / 2 : null,
    maximum: values.at(-1) ?? null,
  };
  return { summary, records };
}

export function profileCsv(sheet: Sheet, marker: string) {
  return csv(sheet.headers.map((_, i) => ({
    column: i + 1, ...profileColumn(sheet, i, marker).summary, null_marker: marker, duplicate_rows: sheet.duplicates,
  })));
}
