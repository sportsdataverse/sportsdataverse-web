import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer } from "./sportsInput.ts";

const yards = z.number().min(-200).max(1000).nullable();
const stat = z.number().min(0).max(100).nullable();
const player = z.strictObject({
  id: z.int().positive(), name: z.string().trim().min(1).max(50),
  position: z.enum(["QB", "RB", "WR", "TE"]), starter: z.boolean(),
  passing: yards, passTD: stat, interceptions: stat, scrimmage: yards, touchdowns: stat, catches: stat,
});
const form = z.strictObject({
  dataset: dataset.pipe(z.array(player).min(1).max(36)),
  week: integer.pipe(z.int().min(1).max(18)), preset: z.enum(["Standard", "Half PPR", "PPR"]),
  passingTD: z.enum(["4", "6"]),
});

export const fantasy: Report = async params => {
  const q = form.parse(params);
  distinct(q.dataset.map(p => String(p.id)));
  const ppr = { Standard: 0, "Half PPR": 0.5, PPR: 1 }[q.preset];
  const players = q.dataset.map(p => {
    const { passing, passTD, interceptions, scrimmage, touchdowns, catches } = p;
    const base = { Player: p.name, Position: p.position, Starter: p.starter };
    if (passing === null || passTD === null || interceptions === null ||
      scrimmage === null || touchdowns === null || catches === null)
      return { ...base, Passing: null, Scrimmage: null, Receptions: null, Points: null };
    const pass = round(passing / 25 + passTD * Number(q.passingTD) - interceptions * 2);
    const rush = round(scrimmage / 10 + touchdowns * 6);
    const receiving = round(catches * ppr);
    return { ...base, Passing: pass, Scrimmage: rush, Receptions: receiving, Points: round(pass + rush + receiving) };
  });
  const starters = players.filter(p => p.Starter);
  if (!starters.length) fail("Choose at least one starter.");
  const best = [...new Set(starters.map(p => p.Position))].flatMap(position =>
    players.filter(p => p.Position === position && p.Points !== null)
      .sort((a, b) => b.Points! - a.Points!)
      .slice(0, starters.filter(p => p.Position === position).length));
  const total = (lineup: typeof players) => lineup.length === starters.length && lineup.every(p => p.Points !== null)
    ? round(lineup.reduce((n, p) => n + p.Points!, 0)) : null;

  return [
    { title: "Week " + q.week + " · " + q.preset,
      note: "Missing projections are excluded from alternatives. Incomplete lineups have no total.",
      rows: [{ Slots: starters.length, Starters: total(starters), "Best available": total(best),
        "Missing projections": players.filter(p => p.Points === null).length }] },
    { title: "Projected points by player",
      note: "Passing earns one per 25 yards, " + q.passingTD + " per TD and −2 per interception. Rushing and receiving earn one per 10 yards and six per TD, plus " + ppr + " per catch.",
      rows: players.map(p => ({ ...p, Suggested: best.includes(p), Projection: p.Points === null ? "Missing" : "Available" })) },
  ];
};
