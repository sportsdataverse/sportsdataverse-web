import { z } from "zod";

export const leagueNames = ["cfb", "nfl", "nba", "wnba", "mbb", "wbb"] as const;
export const identifier = z.string().regex(/^[a-z][a-z0-9_]{0,62}$/);
const column = identifier.refine(s => !s.includes("__"));
export const querySchema = z.object({
  league: z.enum(leagueNames),
  table: identifier,
  limit: z.number().int().min(1).max(250),
  column: z.union([column, z.literal("")]),
  operator: z.enum(["eq", "gte", "lte", "gt", "lt", "ne"]),
  value: z.string().max(120),
  order: z.union([column, z.literal("")]),
  descending: z.boolean(),
}).refine(q => Boolean(q.column) === Boolean(q.value.trim()));

export type Query = z.infer<typeof querySchema>;
export type Row = Record<string, unknown>;
export function initialQuery(league: Query["league"], table: string): Query {
  return { league, table, limit: 25, column: "", operator: "eq", value: "", order: "", descending: false };
}

export function queryString(q: Query) {
  const params = new URLSearchParams({ limit: String(q.limit) });
  if (q.column) params.set(q.column + "__" + q.operator, q.value.trim());
  if (q.order) params.set("order", (q.descending ? "-" : "") + q.order);
  return `${q.league}/${q.table}?${params}`;
}

export function curl(q: Query) {
  return `curl -H "Authorization: Bearer $SDV_API_KEY" 'https://data.sportsdataverse.org/v1/${queryString(q)}'`;
}

// Deliberately narrow grammar. Show the derived parameters before spending a call.
export function ask(text: string, q: Query): Query | null {
  const match = /^(?:show|top) (\d+)(?: (?:rows )?for (\d{4}))?(?: by ([a-z][a-z0-9_]*))?$/i.exec(text.trim());
  if (!match) return null;
  const parsed = querySchema.safeParse({
    ...initialQuery(q.league, q.table), limit: Number(match[1]),
    column: match[2] ? "season" : "", value: match[2] ?? "",
    order: match[3]?.toLowerCase() ?? "", descending: Boolean(match[3]),
  });
  return parsed.success ? parsed.data : null;
}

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
