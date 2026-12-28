import { z } from "zod";
import { round, type Report } from "./read.ts";
import { integer } from "./sportsInput.ts";
import { schedule, type Game } from "./gameContext.ts";

const form = z.strictObject({
  strength: integer.pipe(z.int().min(1).max(100)), travel: integer.pipe(z.int().min(1).max(9999)),
  rest: integer.pipe(z.int().min(1).max(168)), dataset: schedule,
});
const lower = (value: number, width: number) => Math.floor(value / width) * width;
const mean = (games: Game[]) => games.length ? games.reduce((s, g) => s + g.margin, 0) / games.length : null;

export const homeCourt: Report = async params => {
  const q = form.parse(params);
  const bands = new Map<string, { Home: Game[]; Away: Game[] }>();
  const neutral = q.dataset.filter(g => g.venue === "Neutral");
  for (const g of q.dataset) {
    if (g.venue === "Neutral") continue;
    const id = [lower(g.strength, q.strength), lower(g.travelKm, q.travel), lower(g.restHours, q.rest)].join(" / ");
    if (!bands.has(id)) bands.set(id, { Home: [], Away: [] });
    bands.get(id)![g.venue].push(g);
  }
  const matches = [...bands].flatMap(([band, { Home, Away }]) =>
    Home.slice(0, Away.length).map((home, i) => ({ band, home, away: Away[i] })));
  const home = mean(matches.map(m => m.home));
  const away = mean(matches.map(m => m.away));
  const n = matches.length;
  const unpaired = q.dataset.length - neutral.length - 2 * n;
  return [
    { title: "Matched margins",
      note: n ? "Home minus away is an observed difference. Other schedule effects can persist."
        : "No matching pairs. Try wider bands or supply more games.",
      rows: [{ Pairs: n, "Home mean": home === null ? null : round(home), "Away mean": away === null ? null : round(away),
        Difference: home === null || away === null ? null : round(home - away), Unpaired: unpaired, Neutral: neutral.length }] },
    { title: "Matched games", note: "Bands show inclusive lower bounds for opponent strength, km and hours. Each upper bound starts the next band.",
      rows: matches.map(m => ({ Band: m.band, Home: m.home.game, Away: m.away.game,
        "Home margin": m.home.margin, "Away margin": m.away.margin, Difference: m.home.margin - m.away.margin })) },
    { title: "Neutral venues", rows: neutral.map(g => ({ Game: g.game, Date: g.date, Opponent: g.opponent, Margin: g.margin })) },
  ];
};
