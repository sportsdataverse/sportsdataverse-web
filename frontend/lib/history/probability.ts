import { z } from "zod";
import { fail, number, round, type Panel, type Report } from "./read.ts";
import type { Row } from "../workspaceQuery.ts";

function order(r: Row) {
  if (!Number.isSafeInteger(r.game_play_number) || !Number.isSafeInteger(r.period_number) ||
      Number(r.period_number) < 1 || Number(r.game_play_number) < 0) fail("No reliable play order.");
  return [r.period_number, r.game_play_number].join("-");
}

export function replay(plays: Row[], estimates: Row[]) {
  const models = new Map(estimates.map(r => [order(r), r]));
  const keys = new Set(plays.map(order));
  if (!plays.length || keys.size !== plays.length || models.size !== estimates.length ||
      estimates.some(r => !keys.has(order(r)))) fail("Unmatched or ambiguous game plays.");
  const ordered = [...plays].sort((a, b) => Number(a.period_number) - Number(b.period_number) ||
    Number(a.game_play_number) - Number(b.game_play_number));
  let previous: number | null = null;
  return ordered.map((p, index) => {
    const model = models.get(order(p));
    const probability = number(model?.home_win_prob);
    if (probability !== null && (probability < 0 || probability > 1)) fail("Unexpected probability scale.");
    const swing = previous === null || probability === null ? null : round((probability - previous) * 100);
    const row = {
      Play: index + 1, Period: p.period_number, Clock: p.clock_display_value, Home: p.home_score, Away: p.away_score,
      "Home WP %": probability === null ? null : round(probability * 100), "Swing (pp)": swing,
      "Leverage proxy": previous === null ? null : round(4 * previous * (1 - previous)),
      Regime: model?.wp_regime ?? "Unknown", Description: p.text,
    };
    previous = probability;
    return row;
  });
}

export const probability: Report = async (params, read) => {
  const { ids } = z.strictObject({ ids: z.string().trim().regex(/^\d{1,12}(?:,\s*\d{1,12})?$/) }).parse(params);
  const panels: Panel[] = [];
  for (const id of new Set(ids.split(",").map(s => s.trim()))) {
    const filter = { game_id: id };
    const schedule = await read("nba.schedule", "game_id status_type_completed home_abbreviation away_abbreviation game_date", filter, 10);
    const game = schedule.rows[0];
    if (schedule.rows.length !== 1 || game.status_type_completed !== true) fail("Only one confirmed final schedule entry per game is supported.");
    const plays = await read("nba.pbp", "game_id period_number game_play_number clock_display_value home_score away_score text", filter);
    const model = await read("nba.play_wp", "game_id period_number game_play_number home_win_prob wp_regime", filter);
    const rows = replay(plays.rows, model.rows);
    const title = `${game.away_abbreviation} at ${game.home_abbreviation} · ${game.game_date} · ${id}`;
    panels.push({
      title, rows,
      note: "nba.play_wp home win probability. Model version unavailable. The leverage proxy measures pre-play uncertainty as 4p(1−p). Swings compare consecutive estimates in percentage points.",
      plot: { label: title, x: "Play order", y: "Home win probability (%)", probability: true,
        points: rows.map(r => ({ x: r.Play, y: r["Home WP %"], name: "Play " + r.Play })) },
    });
    panels.push({ title: "Largest swings · " + id, rows: rows.filter(r => r["Swing (pp)"] !== null)
      .sort((a, b) => Math.abs(b["Swing (pp)"]!) - Math.abs(a["Swing (pp)"]!)).slice(0, 5) });
  }
  return panels;
};
