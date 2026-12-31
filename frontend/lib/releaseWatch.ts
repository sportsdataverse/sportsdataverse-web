import { z } from "zod";

export const columns = {
  "nba-team-stats": ["value", "stat_name", "team_display_name"],
  "nba-schedule": ["home_score", "away_score", "game_date"],
  "nba-rosters": ["position_abbreviation", "full_name", "team_display_name"],
  "mbb-rosters": ["position_abbreviation", "full_name", "team_display_name"],
};
const dataset = z.enum(["nba-team-stats", "nba-schedule", "nba-rosters", "mbb-rosters"]);
const season = z.int().min(1900).max(2100);
const source = z.object({ dataset, season });
const rule = source.extend({
  column: z.string(), points: z.number().min(0).max(100).multipleOf(0.01),
  quietHours: z.int().min(0).max(720), paused: z.boolean(), revisions: z.boolean(),
}).strict().refine(r => columns[r.dataset].includes(r.column));
export type Rule = z.infer<typeof rule>;
export const target = (r: z.infer<typeof source>) => r.dataset + "/" + r.season;
export const watchList = z.array(rule).min(1).max(24)
  .refine(list => new Set(list.map(target)).size === list.length);

const edition = source.extend({
  revision: z.string().regex(/^[\w.-]{1,64}$/),
  status: z.enum(["verified", "first", "pending", "withdrawn", "revoked"]),
  rows: z.int().min(0).max(500000),
  filled: z.record(z.string().regex(/^[a-z][a-z_]{0,39}$/), z.int().nonnegative()),
  studies: z.array(z.string().trim().min(1).max(60)).max(10),
}).strict().refine(e => Object.entries(e.filled).every(([key, n]) => columns[e.dataset].includes(key) && n <= e.rows));
type Edition = z.infer<typeof edition>;
const snapshot = z.strictObject({
  at: z.iso.datetime({ precision: 0 }), editions: z.array(edition).max(50),
}).refine(s => new Set(s.editions.map(target)).size === s.editions.length);

export function readWindow(before: string, after: string) {
  if (before.length > 50000 || after.length > 50000) return null;
  try {
    const a = snapshot.parse(JSON.parse(before));
    const b = snapshot.parse(JSON.parse(after));
    return Date.parse(a.at) < Date.parse(b.at) ? { a, b } : null;
  } catch { return null; }
}

const valid = (file?: Edition) => file?.status === "first" || file?.status === "verified";

function fieldChange(r: Rule, a?: Edition, b?: Edition) {
  const x = a?.filled[r.column], y = b?.filled[r.column];
  if (!a?.rows || !b?.rows || x === undefined || y === undefined || !valid(a) || !valid(b)) {
    return { match: false, reason: "Need two verified, nonempty counts for " + r.column + "." };
  }
  // Compare integer basis points before rounding. The row bound keeps both products exact.
  const difference = Math.abs(y * a.rows - x * b.rows);
  const match = difference * 10000 > Math.round(r.points * 100) * a.rows * b.rows;
  return { match, reason: r.column + " · " + x + "/" + a.rows + " → " + y + "/" + b.rows +
    " · " + (100 * difference / (a.rows * b.rows)).toFixed(4) + " pp " +
    (match ? "above " : "at or below ") + r.points + " pp before rounding." };
}

export function watchCandidates(rules: Rule[], window: NonNullable<ReturnType<typeof readWindow>>) {
  const { a, b } = window;
  return rules.map(r => {
    const file = target(r);
    const old = a.editions.find(e => target(e) === file);
    const next = b.editions.find(e => target(e) === file);
    const base = { file, quietHours: r.quietHours };
    // An omitted edition does not prove withdrawal. Never carry forward its old study labels.
    if (!next || next.status === "revoked" || old?.status === "revoked") {
      return { ...base, previous: "", current: "", studies: [], checks: [
        { kind: "Access", match: false, reason: next ? "Access revoked." : "Current snapshot missing." },
      ] };
    }
    const withdrawn = next.status === "withdrawn" && valid(old);
    const first = next.status === "first" && !valid(old) && old?.status !== "withdrawn";
    const replacement = valid(next) && valid(old) && next.revision !== old?.revision;
    const column = { kind: "Column · " + r.column, ...fieldChange(r, old, next) };
    const checks = [
      column,
      { kind: "Season", match: first, reason: first ? "First verified release." : "No first verification." },
      { kind: "Replacement", match: replacement, reason: replacement ? "Verified revision changed." : "No verified replacement." },
      { kind: "Withdrawal", match: withdrawn, reason: withdrawn ? "Verified input removed. Review dependent studies." : "No confirmed removal." },
    ].map(check => {
      const blocked = r.paused ? "Rule paused." : !r.revisions && check !== column ? "Edition checks off." : "";
      return blocked ? { ...check, match: false, reason: blocked } : check;
    });
    const describe = (e: Edition) => e.revision + " · " + e.status + " · " + e.rows + " rows · " +
      r.column + " populated in " + (e.filled[r.column] ?? "unknown") + " rows";
    return {
      ...base, previous: old ? describe(old) : "No previous listing", current: describe(next),
      studies: [...new Set([...(old?.studies ?? []), ...next.studies])], checks,
    };
  });
}
