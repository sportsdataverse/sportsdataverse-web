import { z } from "zod";
import { fail, number, round, type Panel, type Report } from "./read.ts";
import type { Row } from "../workspaceQuery.ts";

const coach = z.string().trim().min(1).max(80);
const form = z.strictObject({ first: coach, second: coach, season: z.string().regex(/^\d{4}$/).transform(Number), years: z.enum(["1","2","3"]) });
const normalize = (s: unknown) => String(s).trim().toLowerCase();

function playerRates(rows: Row[]) {
  const rates = new Map<number, number>();
  const seen = new Set<number>();
  for (const row of rows) {
    const id = number(row.player_id), games = number(row.games), yards = number(row.scrimmage_yards);
    if (id === null || row.n_teams !== 1 || !games || yards === null) continue;
    if (seen.has(id)) rates.delete(id);
    else rates.set(id, yards / games);
    seen.add(id);
  }
  return rates;
}

export const coaches: Report = async (params, read) => {
  const { first, second, season: start, years } = form.parse(params);
  const names = [first, second];
  if (normalize(first) === normalize(second) || start + Number(years) > new Date().getUTCFullYear()) fail("Choose two different coaches and past seasons.");
  const rows: Row[] = [], samples: Panel[] = [];
  const totals = names.map(Coach => ({ Coach, Seasons: 0, Plays: 0, Passes: 0 }));
  for (let season = start; season < start + Number(years); season++) {
    const tendencies = await read("cfb.coach_tendencies", "season coach role pos_team_id pos_team games plays passes", { season });
    const schedule = await read("cfb.schedule", "season game_id start_date completed home_id away_id home_points away_points home_pregame_elo away_pregame_elo", { season });
    for (const [index, Coach] of names.entries()) {
      const assignments = tendencies.rows.filter(r => typeof r.coach === "string" && normalize(r.coach) === normalize(Coach));
      if (assignments.length > 1) fail("Multiple assignments share this coach name. A comparison would be ambiguous.");
      const a = assignments[0];
      const base = {
        Coach, Season: season, Team: a?.pos_team ?? "No assignment", Role: a?.role ?? null,
        Interim: /\binterim\b/i.test(String(a?.role)) ? "Yes" : "Unconfirmed",
        Games: a?.games ?? null, Passes: a?.passes ?? null, Plays: a?.plays ?? null,
      };
      const missing = { "Pass %": null, "Wins above Elo": null, "Elo games": null, "Class talent": null, "Recruits": null, "Yards/game change": null, "Players": null };
      if (!a) { rows.push({ ...base, ...missing }); continue; }
      const team = number(a.pos_team_id), passes = number(a.passes), plays = number(a.plays);
      if (!team || plays === null || passes === null || plays < passes || passes < 0) fail("Incomplete assignment totals.");
      const total = totals[index];
      total.Seasons++; total.Plays += plays; total.Passes += passes;
      const games = schedule.rows.filter(g => g.completed === true && (g.home_id === team || g.away_id === team))
        .sort((x, y) => String(x.start_date).localeCompare(String(y.start_date)));
      if (new Set(games.map(g => g.game_id)).size !== games.length) fail("Duplicate game in the schedule.");
      const deltas = games.flatMap(g => {
        const h = number(g.home_pregame_elo), v = number(g.away_pregame_elo);
        const hp = number(g.home_points), vp = number(g.away_points);
        if (h === null || v === null || hp === null || vp === null) return [];
        const win = hp > vp ? 1 : hp === vp ? 0.5 : 0;
        return [(g.home_id === team ? 1 : -1) * (win - 1 / (1 + 10 ** ((v - h) / 400)))];
      });
      const talent = await read("cfb.team_talent", "season team_id talent_composite n_recruits", { season, team_id: team });
      if (talent.rows.length > 1) fail("Ambiguous recruiting record.");
      const rates = async (year: number) => playerRates((await read("cfb.player_seasons_wide",
        "season team_id player_id games n_teams scrimmage_yards", { season: year, team_id: team })).rows);
      const previous = await rates(season - 1), current = await rates(season);
      const gains = Array.from(current).flatMap(([id, value]) => previous.has(id) ? [value - previous.get(id)!] : []);
      rows.push({ ...base, "Pass %": plays ? round(100 * passes / plays) : null,
        "Wins above Elo": deltas.length ? round(deltas.reduce((a, b) => a + b, 0)) : null, "Elo games": deltas.length,
        "Class talent": talent.rows[0]?.talent_composite ?? null, Recruits: talent.rows[0]?.n_recruits ?? null,
        "Yards/game change": gains.length ? round(gains.reduce((a, b) => a + b, 0) / gains.length) : null, Players: gains.length });
      const game = games[0];
      if (game && Number.isSafeInteger(game.game_id)) {
        const plays = await read("cfb.pbp", "season game_id play_id pos_team_id after_timeout pass rush", { season, game_id: Number(game.game_id) });
        const eligible = plays.rows.filter(p => p.pos_team_id === team && p.after_timeout === 1 && (p.pass === true || p.rush === true));
        samples.push({ title: `${Coach} · ${season} · After timeouts in game ${game.game_id}`,
          note: `${eligible.filter(p => p.pass === true).length} passes on ${eligible.length} marked rush or pass plays. This sample cannot identify who called a timeout.`,
          rows: eligible, curl: `curl -H "Authorization: Bearer $SDV_API_KEY" 'https://data.sportsdataverse.org/v1/${plays.path}'` });
      }
    }
  }
  return [{
    title: "Season comparison", rows,
    note: "Team outcomes cover all completed games, including games outside interim assignments. Elo uses the pregame ratings with a 400-point scale and no home adjustment. Player change averages returning single-team players’ scrimmage yards per game. Recruiting and player development reflect team context, not individual coaching effects.",
  }, { title: "Career within selected seasons", rows: totals.map(t => ({ ...t, "Pass %": t.Plays ? round(t.Passes * 100 / t.Plays) : null })) }, ...samples];
};
