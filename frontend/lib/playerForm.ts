import { z } from "zod";
import { normalizeShot, type Shot } from "./platform/viz/surfaces.ts";
import { onSurface, shotBins } from "./platform/viz/shotBins.ts";
import { zoneStats, ZONE_LABELS } from "./platform/viz/shotStats.ts";
import { csv } from "./workspaceQuery.ts";

export const formInput = z.strictObject({
  league: z.enum(["nba", "wnba", "mbb", "wbb"]),
  season: z.number().int().min(1947).max(2100),
  player: z.string().regex(/^[1-9]\d{0,12}$/),
});
export type Selection = z.infer<typeof formInput>;
const id = z.union([z.string().regex(/^\d+$/), z.number().int().positive()]).transform(String);
const count = z.number().int().nonnegative().nullable();
export const boxSchema = z.object({
  game_id: id, game_date: z.iso.date(), athlete_id: id, athlete_display_name: z.string().nullish(),
  season: z.number().int(), did_not_play: z.boolean().nullable(), starter: z.boolean().nullable(),
  points: count, field_goals_attempted: count, field_goals_made: count,
});
const shotSchema = z.object({
  game_id: id, athlete_id_1: id, season: z.number().int(),
  coordinate_x_raw: z.number().nullable(), coordinate_y_raw: z.number().nullable(),
  type_text: z.string().nullable(), scoring_play: z.boolean().nullable(),
});
export type Game = z.infer<typeof boxSchema> & { shots: Shot[] };

export function appearances(selection: Selection, boxes: unknown, attempts: unknown): Game[] {
  const byGame = new Map<string, Game>();
  for (const row of boxSchema.array().parse(boxes)) {
    if (row.athlete_id !== selection.player || row.season !== selection.season || byGame.has(row.game_id)) {
      throw new Error("Unexpected box score.");
    }
    if (row.did_not_play === true || (row.did_not_play == null && row.points == null && row.field_goals_attempted == null)) continue;
    byGame.set(row.game_id, { ...row, shots: [] });
  }
  for (const row of shotSchema.array().parse(attempts)) {
    if (row.athlete_id_1 !== selection.player || row.season !== selection.season) throw new Error("Unexpected shooter.");
    const game = byGame.get(row.game_id);
    if (!game || row.scoring_play === null || !row.type_text) continue;
    const shot = normalizeShot(selection.league, row);
    if (shot && onSurface(shot, "court")) game.shots.push(shot);
  }
  return [...byGame.values()].sort((a,b) => a.game_date.localeCompare(b.game_date) || +a.game_id - +b.game_id);
}

export const windows = [1, 3, 5, 10, 20] as const;
export type Situation = "All" | "Starts" | "Bench";
export function situations(games: Game[]): Situation[] {
  if (!games.length || games.some(g => g.starter == null)) return ["All"];
  const options: Situation[] = ["All"];
  if (games.some(g => g.starter)) options.push("Starts");
  if (games.some(g => !g.starter)) options.push("Bench");
  return options;
}

function total(values: (number | null)[]) {
  return values.includes(null) ? null : values.reduce<number>((sum, n) => sum + Number(n), 0);
}
const rate = (made: number | null, n: number | null) =>
  made === null || !n ? null : Number((made / n * 100).toFixed(1));

/** Each trailing window contains appearances, excluding DNPs. Rates weight attempts. */
export function formReport(selection: Selection, games: Game[], window: number, situation: Situation) {
  if (!windows.some(n => n === window) || !situations(games).includes(situation)) throw new Error("Unsupported split.");
  const pool = games.filter(g => situation === "All" || g.starter === (situation === "Starts"));
  if (pool.length < window) return null;
  const trend = pool.slice(window - 1).map((end, i) => {
    const group = pool.slice(i, i + window);
    const made = total(group.map(g => g.field_goals_made));
    const attempts = total(group.map(g => g.field_goals_attempted));
    return { Through: end.game_date, Points: total(group.map(g => g.points)), Made: made, Attempts: attempts, "FG%": rate(made, attempts) };
  });
  const shots = pool.slice(-window).flatMap(g => g.shots);
  const zones = zoneStats(shots, {kind: "court", court: selection.league}).map(z => ({
    Zone: ZONE_LABELS[z.zone], Made: z.made, Attempts: z.n, "FG%": rate(z.made, z.n),
  }));
  return { trend, zones, bins: shotBins(shots, "court"), mapped: shots.length };
}

export function reportCsv(selection: Selection, games: Game[], window: number, situation: Situation) {
  const report = formReport(selection, games, window, situation);
  if (!report) throw new Error("Not enough games.");
  const base = { ...selection, window, situation };
  return csv([
    ...report.trend.map(t => ({ ...base, ...t, Zone: "", Source: "player_box" })),
    ...report.zones.map(z => ({ ...base, Through: report.trend.at(-1)!.Through, Points: null, ...z, Source: "shots" })),
  ]);
}
