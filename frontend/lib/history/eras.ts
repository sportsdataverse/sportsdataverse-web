import { z } from "zod";
import { fail, round, type Report } from "./read.ts";
import { dataset, distinct, integer, key } from "./sportsInput.ts";

const season = z.int().min(1900).max(2100);
const rate = z.strictObject({ league: key, season, id: key, rate: z.number().min(-1e8).max(1e8) });
const rule = z.strictObject({ league: key, season, change: z.string().trim().min(1).max(100) });
const form = z.strictObject({
  league: key, id: key, metric: key, from: integer.pipe(season), to: integer.pipe(season),
  dataset: dataset.pipe(z.strictObject({ rates: z.array(rate).max(1500), rules: z.array(rule).max(100) })),
});

export const eras: Report = async params => {
  const q = form.parse(params);
  if (q.to < q.from) fail("Check the season range.");
  const selected = (r: { league: string; season: number }) =>
    r.league === q.league && r.season >= q.from && r.season <= q.to;
  const peers = q.dataset.rates.filter(selected);
  distinct(peers.map(r => [r.id, r.season].join("/")));
  const rows = [];
  const markers = q.dataset.rules.filter(selected);
  for (let year = q.from; year <= q.to; year++) {
    const group = peers.filter(r => r.season === year).sort((a, b) => a.rate - b.rate);
    const n = group.length;
    const raw = group.find(r => r.id === q.id)?.rate ?? null;
    const mean = n ? group.reduce((total, r) => total + r.rate, 0) / n : 0;
    const flat = !n || group[0].rate === group[n - 1].rate;
    const sd = flat ? 0 : Math.sqrt(group.reduce((s, r) => s + (r.rate - mean) ** 2, 0) / n);
    rows.push({ Season: year, Raw: raw, "Standard score": sd > 0 && raw !== null ? round((raw - mean) / sd) : null,
      Sample: n, Mean: n ? +mean.toPrecision(7) : null, SD: n ? +sd.toPrecision(7) : null, Min: group[0]?.rate ?? null, Max: group[n - 1]?.rate ?? null,
      "Rule changes": markers.filter(r => r.season === year).map(r => r.change).join(" · ") || null });
  }
  return [{
    title: q.id + " · " + q.metric + " · " + q.league, rows,
    note: "Scores use the league’s population standard deviation including the selected ID. Missing rates and constant groups have no score. Dashed amber lines mark supplied rule changes. Small groups can be unstable.",
    plot: { label: q.metric + " relative to league peers", x: "Season", y: "Standard score", connect: true,
      points: rows.map(r => ({ x: r.Season, y: r["Standard score"], name: q.id, event: r["Rule changes"] })) },
  }, {
    title: "Reference distribution · " + q.metric,
    rows: peers.sort((a, b) => a.season - b.season || a.rate - b.rate || a.id.localeCompare(b.id))
      .map(r => ({ Season: r.season, ID: r.id, Raw: r.rate })),
  }];
};
