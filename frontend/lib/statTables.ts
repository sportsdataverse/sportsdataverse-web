import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";
import type { Row } from "./workspaceQuery.ts";

export const metricNames = {
  pts: "Points", reb: "Rebounds", ast: "Assists",
  pts_per36: "Points per 36", reb_per36: "Rebounds per 36", ast_per36: "Assists per 36",
} as const;
const metric = z.enum(["pts", "reb", "ast", "pts_per36", "reb_per36", "ast_per36"]);
export const statView = z.object({
  league: z.enum(["nba","wnba"]),
  season: z.number().int().min(1947).max(2100),
  minutes: z.number().int().min(0).max(10000),
  rank: metric,
  columns: z.array(metric).max(6),
});
export type StatView = z.infer<typeof statView>;
export const canRank = (tier: unknown) => typeof tier === "string" && ["plus","pro","scale","team","commercial"].includes(tier);

export function viewPath(view: StatView) {
  const {league, season, minutes, rank, columns} = view;
  const params = new URLSearchParams({league,season:String(season),minutes:String(minutes),rank,columns:columns.join(",")});
  return "/workspace?" + params + "#player-table";
}
export function parseView(params: Record<string, string | string[] | undefined>) {
  const {league,season,minutes,rank,columns} = params;
  if (typeof season !== "string" || typeof minutes !== "string" || typeof columns !== "string" ||
      !/^\d{4}$/.test(season) || !/^\d{1,5}$/.test(minutes)) return null;
  const parsed = statView.safeParse({league, season:Number(season), minutes:Number(minutes), rank,
    columns: columns ? columns.split(",") : []});
  return parsed.success ? parsed.data : null;
}

const numeric = (v: unknown) => typeof v === "number" && Number.isFinite(v);
export function leaderboard(view: StatView, rates: Row[], names: Row[]) {
  const players = new Map(names.map(row => [String(row.athlete_id), row.full_name]));
  const compare = (r: Row) => Number(r[view.rank]);
  const eligible = rates.filter(r => numeric(r.minutes) && Number(r.minutes) >= view.minutes && numeric(r[view.rank]))
    .sort((a,b) => compare(b) - compare(a) || Number(a.athlete_id) - Number(b.athlete_id));
  const columns = new Set([view.rank, ...view.columns]);
  let rank = 1;
  return eligible.map((r,i) => {
    if (i && compare(r) !== compare(eligible[i-1])) rank = i+1;
    const row: Row = {
      Rank:rank, Player: players.get(String(r.athlete_id)) || "Player " + r.athlete_id,
      Minutes:r.minutes, Percentile: Number((100 * (eligible.length - rank + 1) / eligible.length).toFixed(1)),
    };
    for (const c of columns) {
      const v = r[c];
      row[metricNames[c]] = typeof v === "number" ? Number(v.toFixed(3)) : null;
    }
    return row;
  });
}

export async function statsPost(req: Request, deps: WorkspaceDeps) {
  const reply = (data: unknown,status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
  if (!deps.enabled) return reply({},404);
  const owner = await deps.owner();
  if (!owner) return reply({message:"Sign in again."},401);
  const parsed = statView.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply({message:"Check the season, minutes and selected metrics."},400);
  const view = parsed.data;
  try {
    const usage = await deps.send({method:"GET",owner,path:"/v1/me/usage"});
    if (!usage.ok) return reply({message:"Could not verify plan access."},usage.status);
    const account = await usage.json();
    if (account.owner !== owner || account.metered !== true || !canRank(account.tier)) return reply({message:"Player tables require Hobby or above."},403);
    const read = async (table:string, columns:string) => {
      const params = new URLSearchParams({season:String(view.season),limit:"5000",select:columns});
      return deps.send({method:"GET", owner, path:`/v1/me/workspace/query/${view.league}/${table}?${params}`});
    };
    const rates = await read("player_season_box_rates","athlete_id,minutes," + Object.keys(metricNames).join(","));
    if (!rates.ok) return reply({message:"Could not load season statistics. Check access and remaining calls."}, rates.status);
    const rows = (await rates.json()).data;
    if (!Array.isArray(rows) || rows.length >= 5000 || rows.some(r => r?.athlete_id == null) ||
        new Set(rows.map(r => String(r.athlete_id))).size !== rows.length) {
      return reply({message:"The season is incomplete or contains duplicate players. Rankings are unavailable."},422);
    }
    if (!rows.length) {
      deps.track?.(owner, "query", account.tier);
      return reply({rows:[]});
    }
    const players = await read("player_core","athlete_id,full_name");
    if (!players.ok) return reply({message:"Player names unavailable. Check your usage."},players.status);
    const names = (await players.json()).data;
    if (!Array.isArray(names) || names.length >= 5000) return reply({message:"Incomplete player directory."},422);
    const ranked = leaderboard(view, rows, names);
    deps.track?.(owner, "query", account.tier);
    return reply({rows: ranked});
  } catch {
    return reply({message:"Unable to load this season. Try again later."},503);
  }
}
