// Browser exports use these helpers without loading the workspace query validator.
export type Row = Record<string, unknown>;

export const displayCell = (v: unknown) => v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);

// Keep response order, even when an integer-like key first appears after the first row.
// Existing non-workspace tables and exports use a fixed first-row schema.
export function resultColumns(rows: Row[], includeLater = true) {
  const seen = new Set<string>();
  for (const row of includeLater ? rows : rows.slice(0, 1)) {
    for (const key of Object.keys(row)) seen.add(key);
  }
  let source = "Source row";
  while (seen.has(source)) source += " #";
  return { keys: [...seen], source };
}

export function csvCell(v: unknown) {
  const value = displayCell(v);
  // Guard text (including headers) without changing negative numbers.
  const safe = typeof v === "string" && /^[\s\p{Cc}]*[=+@-]/u.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function exportRows(rows: Row[], columns: string[], source?: string) {
  // A protected formula header such as '=pts must remain distinct from a literal
  // apostrophe followed by that formula. Escape literal prefixes in that family.
  const header = (source ? [source, ...columns] : columns).map(name =>
    csvCell(/^'+[\s\p{Cc}]*[=+@-]/u.test(name) ? "'" + name : name)
  );
  const lines = [header.join(",")];
  for (const [i, row] of rows.entries()) {
    const values = columns.map(k => csvCell(Object.hasOwn(row, k) ? row[k] : null));
    if (source) values.unshift(csvCell(i + 1));
    lines.push(values.join(","));
  }
  return lines.join("\r\n");
}

export function csv(rows: Row[]) {
  return exportRows(rows, Object.keys(rows[0] ?? {}));
}

export function workspaceCsv(rows: Row[], cited = false) {
  const { keys, source } = resultColumns(rows);
  return keys.length ? exportRows(rows, keys, cited ? source : undefined) : "";
}
