import { z } from "zod";
import { fail, round, type Report } from "./read.ts";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,29}$/);
const time = z.iso.datetime().transform(Date.parse);
const form = z.strictObject({
  cutoff: time, seed: z.string().regex(/^\d{1,9}$/).transform(Number),
  bracket: z.enum(["1-4,2-3", "1-3,2-4", "1-2,3-4"]),
  dataset: z.string().max(100000), locks: z.string().max(4000),
});
const rating = z.strictObject({ team: id, elo: z.number().min(0).max(4000), observed: time, available: time })
  .refine(r => r.observed <= r.available);
const game = z.strictObject({
  id, a: id, b: id, start: time, available: time,
  result: z.strictObject({ winner: id, observed: time, available: time }).optional(),
}).refine(g => g.a !== g.b && (!g.result || ([g.a, g.b].includes(g.result.winner) &&
  g.start <= g.result.observed && g.result.observed <= g.result.available)));
const input = z.strictObject({ version: id, ratings: z.array(rating).max(200), games: z.array(game).max(250) });
const locks = z.array(z.strictObject({ game: id, winner: id })).max(50);
const iterations = 1000;

function json(text: string) {
  try { return JSON.parse(text); } catch { fail("Use valid JSON for the records and result locks."); }
}

export const simulation: Report = async params => {
  const q = form.parse(params);
  const dataset = input.parse(json(q.dataset));
  const selected = locks.parse(json(q.locks));
  const locked = new Map(selected.map(x => [x.game, x.winner]));
  if (locked.size !== selected.length) fail("Use one lock per game.");
  const ratings = new Map<string, z.infer<typeof rating>>();
  const versions = new Set<string>();
  for (const r of dataset.ratings) {
    if (r.available > q.cutoff) continue;
    const old = ratings.get(r.team);
    const key = [r.team, r.observed, r.available].join("/");
    if (versions.has(key)) fail("Ambiguous rating revision.");
    versions.add(key);
    if (!old || old.observed < r.observed || (old.observed === r.observed && old.available < r.available)) ratings.set(r.team, r);
  }
  const teams = [...ratings.keys()].sort();
  const games = dataset.games.filter(g => g.available <= q.cutoff).sort((a, b) => a.id < b.id ? -1 : 1)
    .map(g => ({ id: g.id, a: g.a, b: g.b, known: g.result && g.result.available <= q.cutoff ? g.result.winner : null }));
  if (teams.length < 4 || teams.length > 16 || !games.length || games.some(g => !ratings.has(g.a) || !ratings.has(g.b)) ||
      new Set(games.map(g => g.id)).size !== games.length) fail("Choose a cutoff with 4–16 rated teams and uniquely identified scheduled games.");
  for (const [key, winner] of locked) {
    const g = games.find(r => r.id === key);
    if (!g || g.known || ![g.a, g.b].includes(winner)) fail("Lock only an undecided game and select one of its participants.");
  }

  function simulate(scenario: boolean) {
    const bracket = (scenario ? q.bracket : "1-4,2-3").split(/[-,]/).map(n => Number(n) - 1);
    let state = q.seed;
    // One deterministic draw per game in both runs, including decided games.
    function pick(a: string, b: string) {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      const chance = 1 / (1 + 10 ** ((ratings.get(b)!.elo - ratings.get(a)!.elo) / 400));
      return state / 4294967296 < chance ? a : b;
    }
    const totals = new Map(teams.map(t => [t, { sum: 0, playoffs: 0, finals: 0, titles: 0,
      bins: Array<number>(games.length + 1).fill(0) }]));
    for (let i = 0; i < iterations; ++i) {
      const wins = new Map(teams.map(t => [t, 0]));
      for (const g of games) {
        const draw = pick(g.a, g.b);
        const winner = g.known ?? (scenario ? locked.get(g.id) : null) ?? draw;
        wins.set(winner, wins.get(winner)! + 1);
      }
      for (const [t, n] of wins) {
        const total = totals.get(t)!;
        total.sum += n;
        total.bins[n]++;
      }
      // Stable sort retains the deterministic team ID tiebreak.
      const seeds = [...teams].sort((a, b) => wins.get(b)! - wins.get(a)!);
      const [a, b, c, d] = bracket.map(i => seeds[i]);
      for (const t of [a, b, c, d]) totals.get(t)!.playoffs++;
      const first = pick(a, b), second = pick(c, d);
      totals.get(first)!.finals++; totals.get(second)!.finals++;
      totals.get(pick(first, second))!.titles++;
    }
    return totals;
  }
  const baseline = simulate(false), scenario = simulate(true);
  const pct = (n: number) => round(100 * n / iterations);
  return [{
    title: `Neutral Elo v1 · ${dataset.version} · seed ${q.seed}`,
    note: `Cutoff ${new Date(q.cutoff).toISOString()} · ${games.length} scheduled games · ${games.filter(g => g.known).length} known results. Frozen ratings, 400-point scale, no home adjustment. Baseline uses 1–4 and 2–3 with no locks. Dates rely on your records.`,
    rows: teams.map(team => {
      const before = baseline.get(team)!, after = scenario.get(team)!;
      return { Team: team, Elo: ratings.get(team)!.elo, "Baseline wins": before.sum / iterations, Wins: after.sum / iterations,
        "Baseline playoff %": pct(before.playoffs), "Playoff %": pct(after.playoffs), "Final %": pct(after.finals),
        "Title %": pct(after.titles), "Title change (pp)": pct(after.titles - before.titles) };
    }),
  }, {
    title: "Regular season win distribution",
    rows: teams.flatMap(team => scenario.get(team)!.bins.flatMap((n, wins) => {
      const base = baseline.get(team)!.bins[wins];
      return n || base ? [{ Team: team, Wins: wins, "Baseline %": pct(base), "Scenario %": pct(n) }] : [];
    })),
  }, {
    title: "Results at cutoff and overrides", rows: games.map(g => ({ Game: g.id, A: g.a, B: g.b,
      Known: g.known, Lock: locked.get(g.id) ?? null })),
  }];
};
