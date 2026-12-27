import { z } from "zod";
import { fail, number, round, type Report } from "./read.ts";
import type { Row } from "../workspaceQuery.ts";

const id = z.string().regex(/^\d{1,12}$/);
const form = z.strictObject({ game: id, athlete: id });

function indexed(rows: Row[]) {
  const byId = new Map(rows.map(r => [String(r.athlete_id), r]));
  if (byId.size !== rows.length || rows.some(r => !Number.isSafeInteger(r.athlete_id))) fail("Ambiguous player identity.");
  return byId;
}

export const skills: Report = async (params, read) => {
  const { game, athlete } = form.parse(params);
  const filter = { game_id: game };
  const schedule = await read("nba.schedule", "game_id status_type_completed", filter, 10);
  if (schedule.rows.length !== 1 || schedule.rows[0].status_type_completed !== true) fail("Choose a confirmed final game.");
  const boxes = await read("nba.player_box",
    "game_id athlete_id athlete_display_name starter did_not_play minutes field_goals_made field_goals_attempted steals blocks", filter, 100);
  const target = indexed(boxes.rows).get(athlete);
  if (!target || typeof target.starter !== "boolean" || target.did_not_play !== false) fail("No confirmed playing role for this athlete.");
  const cohort = boxes.rows.filter(r => r.starter === target.starter && r.did_not_play === false);
  const expected = await read("nba.player_game_expected_box",
    "game_id athlete_id pts pts_exp ast ast_exp reb reb_exp rate_games", filter, 100);
  const byId = indexed(expected.rows);
  const player = byId.get(athlete);
  const plays = await read("nba.pbp", "game_id shooter_player_id is_field_goal shot_distance", filter);
  const shots = plays.rows.filter(r => r.is_field_goal === true && String(r.shooter_player_id) === athlete);
  const fga = number(target.field_goals_attempted), fgm = number(target.field_goals_made);
  const measured = shots.length === fga && shots.every(s => number(s.shot_distance) !== null && Number(s.shot_distance) >= 0);
  const games = number(player?.rate_games);
  const rows = [["Scoring", "pts"], ["Playmaking", "ast"], ["Rebounding", "reb"]].map(([label, key]) => {
    const actual = number(player?.[key]), estimate = number(player?.[key + "_exp"]);
    const sample = cohort.flatMap(r => {
      const n = number(byId.get(String(r.athlete_id))?.[key]);
      return n === null ? [] : [n];
    });
    return {
      Skill: label, Actual: actual, Expected: estimate,
      "Expected − actual": estimate === null || actual === null ? null : round(estimate - actual),
      "Actual percentile": actual === null || !sample.length ? null : round(100 * sample.filter(v => v <= actual).length / sample.length),
      "Cohort N": sample.length,
    };
  });
  return [{
    title: String(target.athlete_display_name ?? athlete) + " · " + (target.starter ? "Starters" : "Reserves"),
    rows, note: `NBA expected box · ${games ?? "Unknown"} model reference games. Percentile is the share of measured peers at or below the player, including ties and the player. ` +
      (games === null || games < 10 || rows.some(r => r["Cohort N"] < 10) ? "Small or unknown sample." : ""),
  }, {
    title: "Shooting, rim pressure and defense",
    rows: [{ Minutes: target.minutes, "FG %": fga && fgm !== null ? round(100 * fgm / fga) : null,
      "Attempts inside 4 ft": measured ? shots.filter(s => Number(s.shot_distance) < 4).length : null,
      Steals: target.steals, Blocks: target.blocks }],
    note: "Blank means unmeasured. Rim attempts require a distance for every field goal attempt. Steals and blocks capture only part of defense.",
  }];
};
