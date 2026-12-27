import { z } from "zod";
import { initialQuery, querySchema, type Query, type Row } from "./workspaceQuery.ts";

export const questionLimit = 160;
export const evidenceLimit = 25;
const operators = { "=": "eq", ">": "gt", "<": "lt", ">=": "gte", "<=": "lte", "!=": "ne" } as const;

const validSeason = (value: string) => /^\d{4}$/.test(value) && Number(value) >= 1850 && Number(value) <= 2100;

export const evidenceQuery = querySchema.strict().refine(q =>
  q.limit <= evidenceLimit && Boolean(q.order) && (q.column !== "season" || validSeason(q.value))
);
export const approvedRequest = z.strictObject({
  action: z.literal("evidence"), approved: z.literal(true), query: evidenceQuery,
});

const usage = z.object({
  owner: z.string().min(1), tier: z.string(), metered: z.literal(true),
  used: z.number().int().nonnegative(), quota: z.number().int().nonnegative().nullable(),
});

export function evidenceAccess(account: unknown, owner: string) {
  const parsed = usage.safeParse(account);
  if (!parsed.success || parsed.data.owner !== owner) return "unavailable";
  const { tier, used, quota } = parsed.data;
  if (!["pro", "scale", "team", "commercial"].includes(tier)) return "upgrade";
  if (quota !== null && used >= quota) return "exhausted";
  return "available";
}
export type EvidenceAccess = ReturnType<typeof evidenceAccess>;

type Proposal = { query: Query } | { clarify: string };
const clarify = "Name one numeric column. Try “Top 5 by pts in 2025” or “Bottom 3 by ast where minutes >= 500”.";

// The question stays in the browser. Accept an entire supported request or
// ask for clarification. Never silently drop a second filter or extra clause.
export function interpret(text: string, dataset: Pick<Query, "league" | "table">): Proposal {
  if (text.length > questionLimit) return { clarify: `Shorten the question to ${questionLimit} characters.` };
  const question = text.trim().toLowerCase().replace(/\?$/, "").replace(/ +/g, " ");
  const ranking = /^(top|bottom) (\d+)(?: rows)?(?: for (\d{4}))? by ([a-z][a-z0-9_]*)(.*)$/.exec(question);
  const extreme = /^(?:what (?:is|was)|who (?:has|had)) the (highest|lowest|most|fewest) ([a-z][a-z0-9_]*)(.*)$/.exec(question);
  if (!ranking && !extreme) return { clarify };
  const limit = ranking ? Number(ranking[2]) : 1;
  if (limit < 1 || limit > evidenceLimit) return { clarify: `Choose 1–${evidenceLimit} rows or use manual filters.` };
  const order = ranking ? ranking[4] : extreme![2];
  const suffix = ranking ? ranking[5] : extreme![3];
  const descending = ranking ? ranking[1] === "top" : ["highest", "most"].includes(extreme![1]);
  const query = { ...initialQuery(dataset.league, dataset.table), order, descending, limit };
  const year = ranking?.[3] ?? /^ (?:in|for) (\d{4})$/.exec(suffix)?.[1];
  const filter = /^ where ([a-z][a-z0-9_]*) (>=|<=|!=|=|>|<) (-?\d+(?:\.\d+)?)$/.exec(suffix);
  if (year && !(ranking?.[3] && suffix)) {
    query.column = "season";
    query.value = year;
  } else if (!year && filter && Number.isSafeInteger(Math.trunc(Number(filter[3])))) {
    query.column = filter[1];
    query.operator = operators[filter[2] as keyof typeof operators];
    query.value = filter[3];
  } else if (suffix) {
    return { clarify: "Use one season or one numeric filter, with spaces around the comparison." };
  }
  if (query.column === "season" && !validSeason(query.value)) {
    return { clarify: "Choose a season between 1850 and 2100." };
  }
  return evidenceQuery.safeParse(query).success ? { query } : { clarify };
}

// A follow-up always starts from the last server-verified request. The only
// supported edits replace the one filter or the row count, never the metric.
export function followUp(text: string, previous: Query): Proposal {
  if (text.length > questionLimit || !evidenceQuery.safeParse(previous).success) {
    return { clarify: "Start with a new ranking question." };
  }
  const clean = text.trim().toLowerCase().replace(/\?$/, "").replace(/ +/g, " ");
  const year = /^(?:what about|how about|same for|in|for|change season to) (\d{4})$/.exec(clean);
  if (year || clean.startsWith("where ")) {
    const order = previous.descending ? "Top" : "Bottom";
    const filter = year ? "in " + year[1] : clean;
    return interpret(`${order} ${previous.limit} by ${previous.order} ${filter}`, previous);
  }
  const count = /^(?:show|limit to) (\d+)(?: rows)?$/.exec(clean);
  if (count) {
    const result = evidenceQuery.safeParse({ ...previous, limit: Number(count[1]) });
    return result.success ? { query: result.data } : { clarify: "Choose 1–25 rows." };
  }
  if (/^(what about|how about|where \w*name|same for)\b/.test(clean)) {
    return { clarify: "Names can be ambiguous. Use a numeric ID such as “where player_id = 42” or specify a season." };
  }
  return interpret(text, previous);
}

// Include every cited column, even when the first returned row lacks one.
// Source numbers survive sorting and match the square chart labels.
export function citedRows(rows: Row[]): Row[] {
  const keys = [...new Set(rows.flatMap(row => Object.keys(row)))];
  let source = "Source row";
  while (keys.includes(source)) source += " #";
  return rows.map((row, i) => Object.fromEntries([
    [source, i + 1], ...keys.map(k => [k, Object.hasOwn(row, k) ? row[k] : null]),
  ]));
}

// Scope the claim to returned numeric cells. A page of results cannot prove
// a full-season record or establish that a top-N cutoff contains every tie.
export function answer(query: Query, rows: Row[]) {
  if (!rows.length) return "No matching rows. Try another season or filter.";
  const values = rows.flatMap((row, index) => {
    const value = row[query.order];
    return typeof value === "number" && Number.isFinite(value) ? [{ value, row: index + 1 }] : [];
  });
  if (!values.length) return `No numeric values for ${query.order}. Choose another order column.`;
  const best = (query.descending ? Math.max : Math.min)(...values.map(item => item.value));
  const sources = values.filter(item => item.value === best).map(item => item.row);
  const label = query.descending ? "Highest" : "Lowest";
  const winner = sources.length === 1 ? rows[sources[0] - 1] : undefined;
  // Cite a returned identifier when available, without guessing from other datasets.
  const field = ["player_name", "full_name", "athlete_display_name", "athlete_id", "player_id", "team_name"]
    .find(key => {
      const value = winner?.[key];
      return (typeof value === "string" && value.trim() && value.length <= 100) || typeof value === "number";
    });
  const identity = winner && field ? ` (${field} = ${JSON.stringify(winner[field])})` : "";
  return `${label} ${query.order} among ${values.length} numeric ${values.length === 1 ? "value" : "values"} returned was ${best}. See source ${sources.length === 1 ? "row" : "rows"} ${sources.join(", ")}${identity}.`;
}
