import { z } from "zod";
import { fail, type Report } from "./read.ts";

const team = z.string().trim().toUpperCase().regex(/^[A-Z]{2,4}$/);
const form = z.strictObject({
  date: z.iso.date(), team, opponent: team, table: z.enum(["game_flow", "game_matchups", "shots"]),
}).refine(q => q.team !== q.opponent);
const columns = {
  game_flow: "team_id pts opp_pts lead_sec tied_sec trail_sec largest_lead lead_changes",
  shots: "period clock team_tricode player_name shot_result shot_value shot_distance",
  game_matchups: "off_team_tricode off_family_name def_family_name partial_possessions player_points matchup_assists",
};

export const games: Report = async (params, read) => {
  const { date, team, opponent, table } = form.parse(params);
  const schedule = await read("nba_stats.schedule",
    "game_id game_date home_team_abbreviation away_team_abbreviation home_wl away_wl season", { game_date: date }, 100);
  const matches = schedule.rows.filter(r =>
    (r.home_team_abbreviation === team && r.away_team_abbreviation === opponent) ||
    (r.home_team_abbreviation === opponent && r.away_team_abbreviation === team));
  const game = matches[0];
  if (!game) fail("No matching scheduled game on this date.", 404);
  if (typeof game.game_id !== "string" || !/^\d+$/.test(game.game_id) || !Number.isInteger(game.season) ||
      matches.some(m => m.game_id !== game.game_id || m.season !== game.season ||
        !((m.home_wl === "W" && m.away_wl === "L") || (m.home_wl === "L" && m.away_wl === "W")))) fail("Choose one completed game.");
  const result = await read("nba_stats." + table, "season game_id " + columns[table],
    { season: Number(game.season), game_id: String(game.game_id) });
  const title = `${game.away_team_abbreviation} at ${game.home_team_abbreviation} · ${date} · Game ${game.game_id}`;
  return [{ title, rows: result.rows,
    note: `NBA.com · nba_stats.${table} · ${result.rows.length ? result.rows.length + " records" : "Report unavailable"} · Updated ${result.modified ?? "date unavailable"}`,
    curl: `curl -H "Authorization: Bearer $SDV_API_KEY" 'https://data.sportsdataverse.org/v1/${result.path}'`,
  }];
};
