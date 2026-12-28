import { z } from "zod";
import type { League } from "./leagueImport.ts";

const runs = 1024;
const score = z.number().min(-10000).max(10000);
const form = z.strictObject({
  berths: z.int().positive(),
  seed: z.int().min(0).max(4294967295),
  tiebreak: z.enum(["points", "id"]),
  deviation: z.number().min(0).max(1000),
  games: z
    .array(
      z.strictObject({
        week: z.int().min(1).max(52),
        a: z.string(),
        b: z.string(),
        scoreA: score,
        scoreB: score,
        state: z.enum(["final", "locked", "projected"]),
      }),
    )
    .min(1)
    .max(624),
});
export function playoffOdds(league: League, input: unknown) {
  const q = form.parse(input);
  const ids = league.teams.map((t) => t.id).sort();
  if (q.berths > ids.length) throw Error("Too many berths");
  const seen = new Set<string>();
  const games = q.games
    .map((g) => {
      for (const id of [g.a, g.b]) {
        const k = g.week + "/" + id;
        if (!ids.includes(id) || seen.has(k)) throw Error("Invalid matchup");
        seen.add(k);
      }
      return {
        ...g,
        a: ids.indexOf(g.a),
        b: ids.indexOf(g.b),
        aWins: 0,
        inOnWin: 0,
        bWins: 0,
        inOnLoss: 0,
      };
    })
    .sort((x, y) => x.week - y.week || x.a - y.a);

  let seed = q.seed;
  const random = () =>
    ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) + 0.5) / 4294967296;
  const noise = () =>
    q.deviation *
    Math.sqrt(-2 * Math.log(random())) *
    Math.cos(2 * Math.PI * random());
  const counts = ids.map(() => 0);
  for (let r = 0; r < runs; r++) {
    const wins = ids.map(() => 0),
      points = ids.map(() => 0),
      outcomes = [];
    for (const g of games) {
      const a = g.scoreA + (g.state === "projected" ? noise() : 0),
        b = g.scoreB + (g.state === "projected" ? noise() : 0);
      points[g.a] += a;
      points[g.b] += b;
      wins[g.a] += a > b ? 1 : a === b ? 0.5 : 0;
      wins[g.b] += b > a ? 1 : a === b ? 0.5 : 0;
      outcomes.push(Math.sign(a - b));
    }
    const top = new Set(
      ids
        .map((_, i) => i)
        .sort(
          (a, b) =>
            wins[b] - wins[a] ||
            (q.tiebreak === "points" ? points[b] - points[a] : 0) ||
            a - b,
        )
        .slice(0, q.berths),
    );
    for (const i of top) counts[i]++;
    for (const [i, g] of games.entries()) {
      if (outcomes[i] > 0) {
        g.aWins++;
        if (top.has(g.a)) g.inOnWin++;
      }
      if (outcomes[i] < 0) {
        g.bWins++;
        if (top.has(g.a)) g.inOnLoss++;
      }
    }
  }
  return {
    runs,
    teams: ids.map((id, i) => ({
      id,
      qualified: counts[i],
      probability: counts[i] / runs,
    })),
    impact: games
      .filter((g) => g.state === "projected" && g.aWins && g.bWins)
      .map((g) => ({
        Week: g.week,
        Team: ids[g.a],
        Opponent: ids[g.b],
        "Simulated wins": g.aWins,
        "Simulated losses": g.bWins,
        "Swing (pp)": +(
          100 *
          (g.inOnWin / g.aWins - g.inOnLoss / g.bWins)
        ).toFixed(2),
      }))
      .sort((a, b) => Math.abs(b["Swing (pp)"]) - Math.abs(a["Swing (pp)"])),
  };
}
