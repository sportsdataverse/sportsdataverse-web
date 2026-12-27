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
export function csv(rows: Row[]) {
  const columns = Object.keys(rows[0] ?? {});
  const cell = (v: unknown) => {
    const value = displayCell(v);
    const safe = typeof v === "string" && /^\s*[=+@-]/.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  return [columns, ...rows.map(row => columns.map(k => row[k]))].map(row => row.map(cell).join(",")).join("\r\n");
}
