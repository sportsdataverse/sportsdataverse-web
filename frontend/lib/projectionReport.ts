import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";
import { reportAccess, reportError, reportReply } from "./workspaceReport.ts";

const league = z.enum(["nba", "nba_stats", "mbb", "wbb"]);
type League = z.infer<typeof league>;
const isNBA = (l: League) => l === "nba" || l === "nba_stats";
const dataset = (l: League) => isNBA(l) ? "projected_box" : "preseason_outlook";
const selection = z.object({
  league, season: z.number().int().min(1947).max(2100),
  game: z.string().regex(/^\d{1,15}$/).optional(),
}).strict().refine(s => isNBA(s.league) === Boolean(s.game));

const id = z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).transform(String);
const date = z.iso.date();
const number = z.number().nullish();
const snapshot = z.object({
  season: z.number().int(), forecast_date: date.nullish(), as_of: date.nullish(),
});
const box = snapshot.extend({
  game_id: z.string(), game_date: date, player_id: id, player_name: z.string(),
  play_prob: z.number().min(0).max(1).nullish(), proj_min: number, proj_pts: number,
  proj_reb: number, proj_ast: number, proj_fg3m: number, proj_stl: number, proj_tov: number,
});
const log = z.object({
  game_id: z.string(), player_id: id, season: z.number().int(), wl: z.string().nullish(),
  pts: number, reb: number, ast: number, min: number, fg3m: number, stl: number, tov: number,
});
const college = snapshot.extend({
  team_id: id, team: z.string(), opening_date: date.nullish(), rating: number,
  rating_lo: number, rating_hi: number, proj_wins: number, proj_losses: number,
  wins_lo: number, wins_hi: number, actual_wins: number, is_final: z.boolean().nullish(),
});
const metrics = { pts: "Points", reb: "Rebounds", ast: "Assists", min: "Minutes", fg3m: "Threes", stl: "Steals", tov: "Turnovers" } as const;
const error = (predicted: number | null | undefined, actual: number | null | undefined) =>
  predicted == null || actual == null ? null : +Math.abs(actual - predicted).toFixed(3);

export function compareBox(raw: unknown[], results: unknown[], season: number, game: string, today: string) {
  const observed = new Map<string, z.infer<typeof log>>();
  for (const row of log.array().parse(results)) {
    if (row.game_id !== game || row.season !== season || observed.has(row.player_id)) throw Error("Inconsistent box scores");
    if (row.wl === "W" || row.wl === "L") observed.set(row.player_id, row);
  }
  return box.array().parse(raw).map(r => {
    if (r.game_id !== game || r.season !== season) throw Error("Unexpected game");
    const asOf = r.forecast_date ?? r.as_of;
    const actual = r.game_date <= today ? observed.get(r.player_id) : undefined;
    const row: Record<string, string | number | null> = {
      Player: r.player_name, Game: game, Date: r.game_date, Forecast: asOf ?? "Unavailable",
      "Play probability": r.play_prob ?? null, Result: actual ? "Final" : r.game_date > today ? "Upcoming" : "Unavailable",
    };
    for (const key of Object.keys(metrics) as (keyof typeof metrics)[]) {
      const label = metrics[key], predicted = r[`proj_${key}`], value = actual?.[key];
      row[label + " projected"] = predicted ?? null;
      row[label + " actual"] = value ?? null;
      row[label + " absolute error"] = asOf && asOf <= r.game_date ? error(predicted, value) : null;
    }
    return row;
  });
}

export function compareCollege(raw: unknown[], season: number, today: string) {
  return college.array().parse(raw).map(r => {
    if (r.season !== season) throw Error("Unexpected season");
    const asOf = r.forecast_date ?? r.as_of;
    // Tournament wins in an overall standings table cannot grade a regular-season forecast.
    const wins = r.is_final && r.opening_date && r.opening_date <= today ? r.actual_wins : null;
    return {
      Team: r.team, Forecast: asOf ?? "Unavailable", "Season opens": r.opening_date ?? null,
      "Projected wins": r.proj_wins ?? null, "Actual wins": wins ?? null,
      "Wins absolute error": asOf && r.opening_date && asOf <= r.opening_date ? error(r.proj_wins, wins) : null,
      "Projected losses": r.proj_losses ?? null, "Wins low": r.wins_lo ?? null, "Wins high": r.wins_hi ?? null,
      "Adjusted margin": r.rating ?? null, "Margin low": r.rating_lo ?? null, "Margin high": r.rating_hi ?? null,
    };
  });
}

export async function projectionPost(req: Request, deps: WorkspaceDeps) {
  const parsed = selection.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reportError("Choose a season and a valid game for NBA forecasts.", 400);
  const {league, season, game} = parsed.data;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone:"America/New_York" }).format(new Date());
  try {
    const account = await reportAccess(deps, "player_projections");
    if (account instanceof Response) return account;
    const params = new URLSearchParams({season: String(season)});
    if (game) params.set("game_id", game);
    const original = await account.read(league, dataset(league), params, 1000);
    if (original instanceof Response) return original;
    if (original.more) return reportError("The source is incomplete. Try a smaller selection.", 422);
    if (!game) return reportReply({ rows:compareCollege(original.rows, season, today) });
    let results: unknown[] = [];
    let notice = "";
    const projections = box.array().parse(original.rows);
    if (projections.some(r => r.season !== season || r.game_id !== game)) return reportError("Unexpected game selection.", 502);
    if (projections.some(r => r.game_date <= today)) {
      const actuals = await account.read("nba_stats","player_game_logs",new URLSearchParams({
        season:String(season),game_id:game,select:Object.keys(log.shape).join(","),
      }),250).catch(() => reportError("Game logs unavailable.",503));
      if (actuals instanceof Response || actuals.more) notice = "Complete game logs are unavailable. Showing projections only.";
      else results = actuals.rows;
    }
    return reportReply({ rows:compareBox(projections, results, season, game, today), notice });
  } catch {
    return reportError("Could not verify the projection source.", 502);
  }
}

export async function availableProjections(deps: WorkspaceDeps) {
  const account = await reportAccess(deps, "player_projections");
  if (account instanceof Response) return account;
  const available = await Promise.all(league.options.map(async key => {
    const tables = await account.catalog(key).catch(() => null);
    return Array.isArray(tables) && tables.includes(dataset(key)) ? key : null;
  }));
  return available.filter((l): l is League => l !== null);
}
