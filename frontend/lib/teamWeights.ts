import { benchmarks, metrics, type Choices } from "./teamBenchmarks.ts";
import { csv } from "./workspaceQuery.ts";
import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";

type Metric = typeof metrics[number][0];
type Weights = Partial<Record<Metric, number>>;
export const levels = [5,4,3,2,1,0,-1,-2,-3,-4,-5];
export const presets: { name:string; weights:Weights }[] = [
  { name:"Balanced", weights:{avgPoints:2, avgRebounds:2, avgAssists:1, avgTurnovers:-1, fieldGoalPct:1, threePointPct:1} },
  { name:"Shooting", weights:{avgPoints:1, fieldGoalPct:2, threePointPct:2} },
  { name:"Ball control", weights:{avgAssists:2, avgTurnovers:-3} },
];

function parseWeights(options: Choices): Weights | null {
  const weights: Weights = {};
  for (const [key] of metrics) {
    if (options[key] === undefined) continue;
    const value = levels.find(level => String(level) === options[key]);
    if (value === undefined) return null;
    weights[key] = value;
  }
  // A partial custom selection includes only the explicitly weighted measures.
  return Object.keys(weights).length ? weights : presets[0].weights;
}

export function teamWeights(options: Choices) {
  const {season, team, min} = options;
  const population = benchmarks({season, team, min});
  const weights = parseWeights(options);
  if (!population || !weights) return null;
  const reports = metrics.flatMap(([metric]) => {
    const weight = weights[metric];
    if (!weight) return [];
    const report = benchmarks({season,team,min,metric})!;
    return [{metric,weight,report}];
  });
  if (!reports.length) return null;
  const total = reports.reduce((sum,r) => sum + Math.abs(r.weight),0);
  const maxUnits = 2 * (population.rows.length - 1);
  const equal: Weights = Object.fromEntries(reports.map(r => [r.metric, Math.sign(r.weight)]));
  const scored = population.rows.map(({code,games}) => {
    const parts = reports.map(({metric,weight,report}) => {
      const value = report.rows.find(r => r.code === code)!.value;
      // Twice the zero-based midrank keeps totals integral through all tie comparisons.
      const units = report.rows.reduce((sum,r) =>
        sum + (r.value === value ? 1 : (value - r.value) * weight > 0 ? 2 : 0), -1);
      const weighted = units * Math.abs(weight);
      return { metric, value, weight, weighted, label:report.label, digits:report.digits, link:report.link(),
        percentile:100 * units / maxUnits, points:100 * weighted / (maxUnits * total), units };
    });
    const sum = parts.reduce((acc,p) => acc + p.weighted,0);
    const baseline = parts.reduce((acc,p) => acc + p.units,0);
    return { code, games, sum, baseline, parts, score:100 * sum / (maxUnits * total) };
  }).sort((a,b) => b.sum - a.sum || a.code.localeCompare(b.code));
  const rows = scored.map(r => {
    const rank = 1 + scored.findIndex(t => t.sum === r.sum);
    const equalRank = 1 + scored.filter(t => t.baseline > r.baseline).length;
    const parts = r.parts.map((p,i) => {
      const remaining = r.sum - p.weighted;
      const without = reports.length === 1 ? null :
        1 + scored.filter(t => t.sum - t.parts[i].weighted > remaining).length;
      return { ...p, without };
    });
    return { code:r.code, games:r.games, score:r.score, rank, equalRank, shift:equalRank-rank, parts };
  });
  const selected = rows.find(r => r.code === population.focus.code);
  const link = (selection: Weights = weights, change: Partial<{team:string;min:string}> = {}) => {
    const query = new URLSearchParams({season:String(population.year),team:population.focus.code,min:population.min,...change});
    for (const [key] of metrics) if (selection[key]) query.set(key,String(selection[key]));
    return "/data/weights?" + query;
  };
  return { population, rows, weights, total, equal, selected, link, count:reports.length };
}

/** Vary only one magnitude, holding the eligible population and direction fixed. */
export function weightSteps({ selected, rows, link, total, weights }: NonNullable<ReturnType<typeof teamWeights>>) {
  if (!selected) return [];
  const sums = rows.map(row => row.parts.reduce((sum, p) => sum + p.weighted, 0));
  return selected.parts.flatMap(({ metric, weight, label }, index) => [-1, 1].flatMap(step => {
    const next = weight + Math.sign(weight) * step;
    if (!next || !levels.includes(next)) return [];
    const changed = rows.map((row, i) => sums[i] + row.parts[index].units * step);
    const ranks = changed.map(value => 1 + changed.filter(n => n > value).length);
    const focus = rows.indexOf(selected);
    return [{
      metric, label, weight, next, rank: ranks[focus], change: selected.rank - ranks[focus],
      score: 100 * changed[focus] / (2 * (rows.length - 1) * (total + step)),
      moved: rows.filter((r,i) => r.rank !== ranks[i]).length,
      leaders: rows.filter((_,i) => ranks[i] === 1).map(r => r.code),
      url: link({ ...weights, [metric]: next }) + "#results",
    }];
  })).sort((a,b) => b.moved - a.moved || Math.abs(b.change) - Math.abs(a.change));
}

export function weightsDownload(query: URLSearchParams) {
  const options: Choices = {};
  for (const key of ["season","team","min",...metrics.map(([key]) => key)]) {
    if (query.getAll(key).length > 1) return null;
    options[key] = query.get(key) ?? undefined;
  }
  const result = teamWeights(options);
  if (!result) return null;
  const {population,rows,link} = result;
  const {source,year,min} = population;
  if (query.has("detail")) {
    if (query.get("detail") !== "steps" || query.getAll("detail").length !== 1 || !result.selected) return null;
    const focus = result.selected;
    const data = csv(weightSteps(result).map(s => ({
      season: year, minimum_games: Number(min), team: focus.code, teams: rows.length,
      original_rank: focus.rank, original_score: focus.score, metric: s.metric, weight: s.weight,
      revised_weight: s.next, revised_rank: s.rank, places_gained: s.change, revised_score: s.score,
      teams_moved: s.moved, leaders: s.leaders.join(" "), original: SITE + link(), revised: SITE + s.url,
      source: source.url, sha256: source.digest, attribution: "ESPN via SportsDataverse", license,
    })));
    return { data, name: "nba-weight-steps.csv" };
  }
  const data = csv(rows.map(r => ({
    year, minimum_games:Number(min), team:r.code, games:r.games, score:r.score, rank:r.rank,
    equal_weight_rank:r.equalRank, places_gained:r.shift,
    ...Object.fromEntries(r.parts.flatMap(p => [
      [p.metric,p.value], [p.metric + "_weight",p.weight], [p.metric + "_percentile",p.percentile],
      [p.metric + "_points",p.points], [p.metric + "_rank_without",p.without],
    ])),
    report:SITE + link(), source:source.url, sha256:source.digest, attribution:"ESPN via SportsDataverse", license,
  })));
  return {data, name:"nba-" + year + "-weights-" + min + "gp.csv"};
}
