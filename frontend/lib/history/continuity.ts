import { z } from "zod";
import { fail, number, round, type Report } from "./read.ts";
import type { Row } from "../workspaceQuery.ts";

const id = z.string().regex(/^\d{1,14}$/);
const form = z.strictObject({
  league: z.enum(["mbb","wbb"]), team: id, season: z.string().regex(/^\d{4}$/).transform(Number),
  years: z.enum(["1","2","3"]), classifications: z.string().max(15000),
});
const classifications = z.array(z.strictObject({
  season: z.number().int(), id, kind: z.enum(["graduate","transfer in","transfer out","recruit"]),
  stars: z.number().int().min(1).max(5).optional(),
}).refine(r => r.stars === undefined || r.kind === "recruit")).max(120);

function team(roster: Row[], boxes: Row[]) {
  const athletes = new Map<string, { minutes: number; starts: number }>();
  const seen = new Set<string>();
  for (const r of roster) {
    const key = String(r.athlete_id);
    if (!id.safeParse(key).success) fail("Unresolved roster identity.");
    athletes.set(key, { minutes: 0, starts: 0 });
  }
  for (const b of boxes) {
    if (b.did_not_play === true) continue;
    const key = String(b.athlete_id), player = athletes.get(key), minutes = number(b.minutes);
    const game = b.game_id + "/" + key;
    if (!player || seen.has(game) || !Number.isSafeInteger(b.game_id) || typeof b.starter !== "boolean" ||
        b.did_not_play !== false || minutes === null || minutes < 0) fail("Ambiguous or incomplete team minutes.");
    seen.add(game);
    player.minutes += minutes;
    if (b.starter) player.starts++;
  }
  const total = Array.from(athletes.values()).reduce((sum, r) => sum + r.minutes, 0);
  if (!total) fail("No recorded team minutes for a requested season.");
  return { athletes, total };
}

export const continuity: Report = async (params, read) => {
  const q = form.parse(params);
  const stop = q.season + Number(q.years);
  if (stop > new Date().getUTCFullYear()) fail("Choose past seasons.");
  let records: unknown;
  try { records = JSON.parse(q.classifications); } catch { fail("Use a JSON array of classifications."); }
  const annotations = classifications.parse(records);
  const byId = new Map(annotations.map(r => [r.season + "/" + r.id, r]));
  if (byId.size !== annotations.length || annotations.some(r => r.season < q.season || r.season >= stop)) {
    fail("Use one classification per player per comparison season.");
  }
  async function load(season: number) {
    const filters = { season, team_id: q.team };
    const roster = await read(q.league + ".rosters", "season team_id athlete_id", filters);
    const box = await read(q.league + ".player_box", "season team_id athlete_id game_id minutes starter did_not_play", filters);
    return team(roster.rows, box.rows);
  }
  let previous = await load(q.season - 1);
  const summary: Row[] = [], movement: Row[] = [];
  for (let season = q.season; season < stop; season++) {
    const current = await load(season);
    const ratings = await read(q.league + ".ratings", "season team_id adj_em games", { season, team_id: q.team });
    if (ratings.rows.length > 1) fail("Ambiguous team results.");
    let returning = 0, starters = 0, arrivals = 0, departures = 0, stars = 0, rated = 0, recruitMinutes = 0;
    const ids = new Set([...previous.athletes.keys(), ...current.athletes.keys()]);
    if (annotations.some(r => r.season === season && !ids.has(r.id))) fail("Classification does not match this roster.");
    for (const athlete of ids) {
      const before = previous.athletes.get(athlete), after = current.athletes.get(athlete);
      const record = byId.get(season + "/" + athlete);
      if (record && (before && after || (!!after !== ["recruit", "transfer in"].includes(record.kind)))) {
        fail("Classification conflicts with observed roster movement.");
      }
      if (before && after) {
        returning += before.minutes;
        if (before.starts) starters++;
      } else if (after) arrivals++;
      else departures++;
      if (record?.stars && after) { stars += record.stars; rated++; recruitMinutes += after.minutes; }
      movement.push({ Season: season, Athlete: athlete, Movement: before && after ? "Returning" : after ? "Arrival" : "Departure",
        Classification: record?.kind ?? (before && after ? "Returning" : "Unknown"), Stars: record?.stars ?? null,
        "Prior starts": before?.starts ?? null, "Prior minutes": before?.minutes ?? null, Minutes: after?.minutes ?? null });
    }
    summary.push({ Season: season, "Prior minutes": previous.total, "Returning minutes": returning,
      "Returning %": round(100 * returning / previous.total), "Returning starters": starters, Arrivals: arrivals, Departures: departures,
      "Rated recruits": rated, "Average stars": rated ? round(stars / rated) : null,
      "Minutes per star": rated ? round(recruitMinutes / stars) : null,
      Games: ratings.rows[0]?.games ?? null, "Adjusted margin": ratings.rows[0]?.adj_em ?? null });
    previous = current;
  }
  return [
    { title: q.league.toUpperCase() + " · Team " + q.team, rows: summary,
      note: "Returning minutes are prior minutes of players on both rosters divided by all prior team minutes. Starters made at least one start. Minutes per star uses current minutes and supplied stars for rated arrivals only." },
    { title: "Player movement", rows: movement, note: "Graduation, recruit ratings and transfers are user classifications. Missing reasons stay unknown." },
  ];
};
