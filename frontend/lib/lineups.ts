import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";
import type { Row } from "./workspaceQuery.ts";

export const lineupSources = {
  lineup_seasons: "Five-player units · season",
  game_lineups_used: "Five-player units · game",
  ncaa_lineups: "Five-player stints · score and date",
  player_on_off: "Player on/off · season",
  game_on_off: "Player on/off · game",
  player_wowy: "Two players · together and apart",
};
export type LineupSource = keyof typeof lineupSources;
const tables = Object.keys(lineupSources) as LineupSource[];
export const availableLineups = (catalog: string[]) => tables.filter(k => catalog.includes(k));
export const canCompare = (tier: unknown) =>
  typeof tier === "string" && ["pro", "scale", "team", "commercial"].includes(tier);
export const isSplit = (table: LineupSource) => ["player_wowy", "player_on_off", "game_on_off"].includes(table);
export const byGame = (table: LineupSource) => table === "game_lineups_used" || table === "game_on_off";
const text = z.string().trim().max(100).refine(s => !/[\r\n]/.test(s));
const id = text.min(1);
const integerId = /^[1-9]\d{0,11}$/;
export const lineupView = z.strictObject({
  league: z.enum(["mbb", "wbb"]),
  table: z.enum(tables),
  season: z.string().regex(/^\d{4}$/).refine(s => Number(s) >= 1900 && Number(s) <= 2100),
  team: id,
  with: z.array(id).max(5),
  without: z.array(id).max(5),
  opponent: text.optional(),
  game: text.optional(),
  date: z.union([z.iso.date(), z.literal("")]).optional(),
  score: z.enum(["", "leading", "tied", "trailing"]).optional(),
}).refine(q => {
  const all = [...q.with, ...q.without];
  if (new Set(all).size !== all.length) return false;
  if (isSplit(q.table) && (q.without.length || q.with.length !== (q.table === "player_wowy" ? 2 : 1))) return false;
  if (q.table === "ncaa_lineups") return !q.game && q.team !== q.opponent;
  if (!integerId.test(q.team) || q.date || q.score) return false;
  if (q.opponent && (!integerId.test(q.opponent) || q.team === q.opponent)) return false;
  return byGame(q.table) || !(q.game || q.opponent);
});
export type LineupView = z.infer<typeof lineupView>;

const players = ["player_1", "player_2", "player_3", "player_4", "player_5"];
const values = ["minutes", "poss", "opp_poss", "pts", "opp_pts", "plus_minus", "off_rtg", "def_rtg", "net_rtg"];
const groups = (q: LineupView) => q.table === "player_wowy" ? ["both", "a_only", "b_only", "neither"] : ["on", "off"];
const fields = (q: LineupView) => {
  if (q.table === "ncaa_lineups") return [
    "date", "opponent", "contest_id", "stint_num", ...players, "duration_mins",
    "start_scored", "start_allowed", "start_diff", "end_diff", "poss", "opp_poss", "pts", "opp_pts", "plus_minus",
  ];
  const game = byGame(q.table) ? ["game_id", "opp_team_id"] : [];
  if (!isSplit(q.table)) return [...game, "lineup_id", ...players, ...values];
  const ids = q.table === "player_wowy" ? ["player_id_a", "player_id_b"] : ["player_id"];
  return [...game, ...ids, ...groups(q).flatMap(group => values.map(k => k + "_" + group))];
};

export function lineupParams(q: LineupView) {
  const stint = q.table === "ncaa_lineups";
  const params = new URLSearchParams({
    season: q.season, [stint ? "team" : "team_id"]: q.team, select: fields(q).join(","), limit: "5000",
  });
  if (q.table === "lineup_seasons") params.set("n_players", "5");
  if (isSplit(q.table) && q.table !== "player_wowy") params.set("player_id", q.with[0]);
  if (q.opponent && !stint) params.set("opp_team_id", q.opponent);
  if (q.date) params.set("date", q.date);
  if (q.game) params.set("game_id", q.game);
  return params;
}

// All efficiencies and totals come from the same upstream split. Keep
// missing values null, including ratings with no qualifying possessions.
export function lineupRows(q: LineupView, rows: Row[]): Row[] {
  if (isSplit(q.table)) {
    return rows.flatMap(row => {
      const pair = q.table === "player_wowy";
      const a = pair ? row.player_id_a : row.player_id;
      const b = row.player_id_b;
      if (a == null || !q.with.includes(String(a)) || (pair && (b == null || String(a) === String(b) || !q.with.includes(String(b))))) return [];
      const labels: Record<string, string> = {
        on: "With " + a, off: "Without " + a, both: "Both", neither: "Neither",
        a_only: a + " only", b_only: b + " only",
      };
      return groups(q).map(group => ({
        ...(byGame(q.table) ? { Game: row.game_id, Opponent: row.opp_team_id } : {}),
        Group: labels[group],
        ...Object.fromEntries(values.map(k => [k, row[k + "_" + group] ?? null])),
      }));
    });
  }
  return rows.filter(row => {
    const unit = new Set(players.map(k => String(row[k] ?? "").trim()));
    if (unit.size !== 5 || unit.has("") || !q.with.every(p => unit.has(p)) || q.without.some(p => unit.has(p))) return false;
    if (q.table === "ncaa_lineups" && q.opponent && row.opponent !== q.opponent) return false;
    if (!q.score) return true;
    const margin = row.start_diff;
    return typeof margin === "number" && (q.score === "tied" ? margin === 0 : q.score === "leading" ? margin > 0 : margin < 0);
  });
}

export async function lineupPost(req: Request, deps: WorkspaceDeps) {
  const reply = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!deps.enabled) return reply({}, 404);
  const owner = await deps.owner();
  if (!owner) return reply({ message: "Sign in again." }, 401);
  const body = lineupView.safeParse(await req.json().catch(() => null));
  if (!body.success) return reply({ message: "Check the team, filters and player choices." }, 400);
  const q = body.data;
  try {
    const usage = await deps.send({ method: "GET", owner, path: "/v1/me/usage" });
    if (!usage.ok) return reply({ message: "Could not confirm plan access." }, usage.status);
    const account = await usage.json();
    if (account.owner !== owner || account.metered !== true || !canCompare(account.tier)) {
      return reply({ message: "Lineups require Developer or above." }, 403);
    }
    const result = await deps.send({
      method: "GET", owner, path: `/v1/me/workspace/query/${q.league}/${q.table}?${lineupParams(q)}`,
    });
    if (!result.ok) return reply({
      message: result.status === 429 ? "Usage limit reached." : "Check season, filters and dataset availability.",
    }, result.status);
    const { data, count, next_cursor, next } = await result.json();
    if (!Array.isArray(data) || data.some(r => !r || typeof r !== "object" || Array.isArray(r))) {
      return reply({ message: "Invalid lineup response." }, 502);
    }
    if (next || next_cursor || data.length >= 5000 || count > data.length) {
      return reply({ message: "Too many results. Narrow the search before comparing." }, 422);
    }
    return reply({ rows: lineupRows(q, data) });
  } catch {
    return reply({ message: "Lineups unavailable. Try again later." }, 503);
  }
}
