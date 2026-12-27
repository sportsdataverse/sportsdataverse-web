import { z } from "zod";
import { fail, number, round, type Report } from "./read.ts";

const weight = z.string().regex(/^-?\d{1,3}(?:\.\d{1,4})?$/).transform(Number);
const metric = z.enum(["adj_o", "adj_d", "raw_o", "raw_d", "adj_tempo", "pts_per36", "ast_per36", "reb_per36"]);
const form = z.strictObject({
  source: z.enum(["mbb teams", "wbb teams", "nba players", "wnba players"]),
  ids: z.string().trim().regex(/^\d{1,12}(?:,\s*\d{1,12}){0,3}$/),
  season: z.string().regex(/^\d{4}$/).transform(Number), years: z.enum(["1", "2", "3"]),
  minimum: z.string().regex(/^\d{1,3}$/).transform(Number),
  x: z.enum(["Season", "A", "B", "Custom"]), y: z.enum(["A", "B", "Custom"]),
  a: metric, b: metric, wa: weight, wb: weight,
});
const units = (name: string) => name === "adj_tempo" ? "possessions" : name.endsWith("_per36") ? "counts per 36 minutes" : "points per 100 possessions";

export const ratings: Report = async (params, read) => {
  const q = form.parse(params);
  const [league, entity] = q.source.split(" ");
  const player = entity === "players";
  if (units(q.a) !== units(q.b) || player !== q.a.endsWith("_per36") || q.a === q.b || q.x === q.y) {
    fail("Use different axes and two distinct measures in the same units. Players use per-36 counts. Teams use offensive and defensive efficiency.");
  }
  const denominator = Math.abs(q.wa) + Math.abs(q.wb);
  if (!denominator) fail("The sum of absolute weights is zero. Set a nonzero weight.");
  const ids = new Set(q.ids.split(",").map(s => s.trim()));
  const id = player ? "athlete_id" : "team_id";
  const rows = [];
  for (let season = q.season; season < q.season + Number(q.years); season++) {
    const dataset = league + (player ? ".player_season_box_rates" : ".ratings");
    const { rows: all } = await read(dataset, `season ${id} games ${q.a} ${q.b}`, { season });
    const seen = new Set<string>();
    const population = all.flatMap(row => {
      const key = String(row[id]);
      if (!/^\d+$/.test(key) || seen.has(key)) fail("Unresolved or repeated identities in the reference population.");
      seen.add(key);
      const a = number(row[q.a]), b = number(row[q.b]), games = number(row.games);
      if (games === null || games < q.minimum || a === null || b === null) return [];
      return [{ key, a, b, games, custom: (q.wa * a + q.wb * b) / denominator }];
    });
    const mean = population.length ? round(population.reduce((s, item) => s + item.custom, 0) / population.length) : null;
    for (const key of ids) {
      const item = population.find(r => r.key === key);
      rows.push({ Season: season, ID: key, Games: item?.games ?? null, A: item?.a ?? null, B: item?.b ?? null,
        Custom: item ? round(item.custom) : null, "Reference mean": mean, "Reference N": population.length });
    }
  }
  const axis = (key: string) => key === "A" ? q.a : key === "B" ? q.b : key;
  return [{
    title: q.source + " · User-defined metric", rows,
    note: `A = ${q.a}, B = ${q.b} · (${q.wa} × A + ${q.wb} × B) ÷ ${denominator} · ${units(q.a)}. Blank rows are absent or below the sample threshold.`,
    plot: {
      label: "Selected records · " + axis(q.y) + " by " + axis(q.x), x: axis(q.x), y: axis(q.y),
      points: rows.flatMap(r => {
        const x = r[q.x];
        return x === null ? [] : [{ x, y: r[q.y], name: r.ID + " · " + r.Season }];
      }),
    },
  }];
};
