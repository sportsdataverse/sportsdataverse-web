import { z } from "zod";
import type { Row } from "./workspaceQuery.ts";
import type { WorkspaceDeps } from "./workspace.ts";
import { canRank } from "./statTables.ts";

type League = "cfb" | "nfl";
type Source = {
  label: string;
  table: string;
  unit?: "player" | "coach" | "team";
  identity: string[];
  stats: string[];
  filter: string;
};

// Keep the dedicated finder behind the customer's catalog. Some workspace
// versions expose only generated tables. Their box-score stats are strings.
export function sources(league: League): Source[] {
  const nfl = league === "nfl";
  const prefix = nfl ? "espn_" : "";
  const teamStats = ["pts", "opp_pts", "total_yds", "pass_yds", "rush_yds", "first_downs", ...(nfl ? ["plays"] : [])];
  return [
    { label: "Player games", table: "game_finder", unit: "player", filter: "athlete_id", identity: [],
      stats: ["pass_yds", "rush_yds", "rec_yds", "pass_td", "rush_td", "rec_td", ...(nfl ? ["targets", "qb_hits"] : [])] },
    { label: "Team games", table: "game_finder", unit: "team", filter: "team_id", identity: [], stats: teamStats },
    ...(nfl ? [{ label: "Coach games", table: "game_finder", unit: "coach" as const, filter: "coach_id", identity: [], stats: teamStats }] : []),
    { label: "Player game box scores", table: prefix + "player_box", filter: "team_id",
      identity: ["game_id", "team_id", "athlete_name", "category"],
      stats: ["passingYards", "rushingYards", "receivingYards", "passingTouchdowns", "rushingTouchdowns", "receivingTouchdowns"] },
    { label: "Team game box scores", table: prefix + "team_box", filter: "team_id",
      identity: ["game_id", "team_id", "team_name"], stats: ["totalYards", "netPassingYards", "rushingYards", "turnovers", "firstDowns"] },
    ...(nfl ? [{ label: "Head coach game logs", table: "team_game_head_coach", filter: "coach_name",
      identity: ["game_date", "pfa_team", "opponent", "coach_name"], stats: ["pf", "pa"] }] : []),
    { label: "Passing seasons", table: "passing", filter: "team_id",
      identity: ["pos_team", "passer_player_name"], stats: ["yards", "dropbacks", "passing_td", "EPAplay", "games", ...(nfl ? ["cpoe"] : [])] },
    { label: "Rushing seasons", table: "rushing", filter: "team_id",
      identity: ["pos_team", "rusher_player_name"], stats: ["yards", "plays", "rushing_td", "EPAplay", "games"] },
    { label: "Receiving seasons", table: "receiving", filter: "team_id",
      identity: ["pos_team", "receiver_player_name"], stats: ["yards", "targets", "catchpct", "EPAplay", "games"] },
    { label: "Team seasons", table: "team_summaries", filter: "team_id",
      identity: ["pos_team", "conference"], stats: ["yards_off", "plays_off", "EPAplay_off", "success_off"] },
    { label: "Coach seasons", table: "coach_tendencies", filter: "coach",
      identity: ["coach", "role", "pos_team"], stats: ["games", "plays", "yards", "epa", "passes", "explosives"] },
  ];
}
export const sourceKey = (s: Source) => s.unit ?? s.table;
export const availableSources = (league: League, tables: string[]) =>
  sources(league).filter(s => tables.includes(s.table));

export const finderView = z.strictObject({
  league: z.enum(["cfb", "nfl"]),
  source: z.string(),
  season: z.string().regex(/^\d{4}$/).refine(v => +v >= 1869 && +v <= 2100),
  order: z.string(),
  direction: z.enum(["desc", "asc"]),
  qualify: z.string(),
  minimum: z.string().regex(/^(?:-?\d{1,10}(?:\.\d{1,8})?)?$/),
  value: z.string().trim().max(90).refine(s => !/[\r\n]/.test(s)),
}).refine(q => {
  const s = sources(q.league).find(s => sourceKey(s) === q.source);
  return s && s.stats.includes(q.order) && s.stats.includes(q.qualify) &&
    (s.filter.startsWith("coach") || /^\d{0,12}$/.test(q.value));
});
export type FinderView = z.infer<typeof finderView>;
export function finderPath(view: FinderView) {
  return "/workspace/finders?" + new URLSearchParams(view);
}

function searchParams(s: Source, q: FinderView) {
  const params = new URLSearchParams();
  if (s.unit) {
    params.set("unit", s.unit);
    params.set("season_from", q.season);
    params.set("season_to", q.season);
    params.set("order", (q.direction === "desc" ? "-" : "") + q.order);
    params.set("limit", "500");
    if (q.minimum) params.set(q.qualify + "__gte", q.minimum);
  } else {
    params.set("season", q.season);
    params.set("limit", "5000");
    params.set("select", [...new Set([...s.identity, q.order, q.qualify])].join(","));
  }
  if (q.value) params.set(s.filter, q.value);
  return params;
}

function numeric(v: unknown) {
  return typeof v === "number" || (typeof v === "string" && v.trim() !== "") ? Number(v) : NaN;
}

// Rank the whole eligible set before local pagination. Never sort text yards
// lexicographically or treat a missing performance as zero.
export function findRows(rows: Row[], q: FinderView) {
  return rows.filter(r => Number.isFinite(numeric(r[q.order])) &&
      (!q.minimum || numeric(r[q.qualify]) >= Number(q.minimum)))
    .sort((a, b) => (q.direction === "desc" ? -1 : 1) * (numeric(a[q.order]) - numeric(b[q.order])));
}

export async function finderPost(req: Request, deps: WorkspaceDeps) {
  const reply = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!deps.enabled) return reply({}, 404);
  const owner = await deps.owner();
  if (!owner) return reply({ message: "Sign in again." }, 401);
  const body = finderView.safeParse(await req.json().catch(() => null));
  if (!body.success) return reply({ message: "Check the season, team or player ID and minimum." }, 400);
  try {
    const usage = await deps.send({ method: "GET", owner, path: "/v1/me/usage" });
    if (!usage.ok) return reply({ message: "Could not confirm plan access." }, usage.status);
    const account = await usage.json();
    if (account.owner !== owner || account.metered !== true || !canRank(account.tier)) {
      return reply({ message: "Football finders require Hobby or above." }, 403);
    }
    const q = body.data;
    const s = sources(q.league).find(s => sourceKey(s) === q.source)!;
    const params = searchParams(s, q);
    const result = await deps.send({
      method: "GET", owner, path: `/v1/me/workspace/query/${q.league}/${s.table}?${params}`,
    });
    if (!result.ok) return reply({
      message: result.status === 429 ? "Usage limit reached." : "Search unavailable. Check the season, filters and plan access.",
    }, result.status);
    const { data, count, next_cursor, next } = await result.json();
    if (!Array.isArray(data) || data.length > Number(params.get("limit")) ||
        data.some(r => !r || typeof r !== "object" || Array.isArray(r))) {
      return reply({ message: "Invalid football results." }, 502);
    }
    if (next || next_cursor || data.length === Number(params.get("limit")) || (typeof count === "number" && count > data.length)) {
      return reply({ message: "Too many results to rank. Narrow the search by team, coach or player." }, 422);
    }
    if (data.length && !data.some(r => Object.hasOwn(r, q.order))) {
      return reply({ message: "This source does not report the requested statistic." }, 502);
    }
    return reply({ rows: findRows(data, q) });
  } catch {
    return reply({ message: "Football search unavailable. Try again later." }, 503);
  }
}
