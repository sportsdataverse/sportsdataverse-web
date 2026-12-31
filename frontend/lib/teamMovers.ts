import { metrics, benchmarks, type Choices } from "./teamBenchmarks.ts";
import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { csv } from "./workspaceQuery.ts";

export const comparisons = [
  ["delta", "Change in value"],
  ["relative", "Relative change (%)"],
  ["places", "Places gained"],
] as const;

export function movers({ season = "2025", metric, min, team, by = "delta", order = "high" }: Choices) {
  const comparison = comparisons.find(([id]) => by === id);
  if (!comparison || (order !== "high" && order !== "low") || (season !== "2025" && season !== "2026")) return null;
  const current = benchmarks({ season, metric, min, team });
  const prior = benchmarks({ season: String(Number(season) - 1), metric, min, team });
  if (!current || !prior) return null;
  // Re-rank both seasons on exactly the same teams, even if published samples differ.
  const pairs = current.rows.flatMap(end => {
    const start = prior.rows.find(row => row.code === end.code);
    return start ? [{ start, end }] : [];
  });
  const rank = (field: "start" | "end", value: number) => 1 + pairs.filter(p =>
    current.ascending ? p[field].value < value : p[field].value > value).length;
  const [sort, label] = comparison;
  const ordered = pairs.map(({ start, end }) => {
    const delta = end.value - start.value;
    const from = rank("start", start.value), to = rank("end", end.value);
    // All eight published measures have strictly positive baselines.
    return { code: start.code, start, end, from, to, delta, places: from - to, relative: 100 * delta / start.value };
  }).sort((a, b) => (order === "high" ? -1 : 1) * (a[sort] - b[sort]) || a.code.localeCompare(b.code));
  const rows = ordered.map(r => ({ ...r, rank: ordered.findIndex(other => other[sort] === r[sort]) + 1 }));
  const selected = rows.find(r => r.code === current.focus.code);
  const changes = rows.map(r => r[sort]);
  const median = (changes[Math.floor((changes.length - 1) / 2)] + changes[Math.floor(changes.length / 2)]) / 2;
  const link = (change: Partial<{ team: string; min: string; order: string; metric: string }> = {}) =>
    "/data/movers?" + new URLSearchParams({ season, metric: current.key, min: current.min, team: current.focus.code,
      by: sort, order, ...change });
  return { prior, current, rows, selected, median, sort, order, label, link };
}

type Movement = NonNullable<ReturnType<typeof movers>>;
export function breadth(report: Movement) {
  const { current, order, sort, rows }=report;
  // Use the same two seasons, sample threshold and paired teams for every measure.
  const measures = metrics.map(([metric]) => movers({metric, season:String(current.year),
    team:current.focus.code, min:current.min, by:sort, order})!);
  const teams = rows.map(r=>{
    const results = measures.map(m=>{
      const row = m.rows.find(x=>x.code===r.code)!;
      const direction = m.current.ascending ? -row.delta : row.delta;
      return { metric:m.current.key, label:m.current.label, digits:m.current.digits,
        lower_better:m.current.ascending, before:row.start.value, after:row.end.value,
        from:row.from, to:row.to, places:row.places, delta:row.delta,
        movement:direction>0 ? "Improved" : direction<0 ? "Declined" : "Unchanged",
        opposite:direction * row.places < 0 };
    });
    const improved = results.filter(x=>x.movement==="Improved").length;
    const declined = results.filter(x=>x.movement==="Declined").length;
    const gained = results.filter(x=>x.places>0).length;
    const lost = results.filter(x=>x.places<0).length;
    const opposite = results.filter(x=>x.opposite).length;
    return { team:r.code, results, improved, declined, flat:results.length-improved-declined,
      gained, lost, held:results.length-gained-lost, opposite };
  }).sort((a,b)=>b.improved-a.improved || a.team.localeCompare(b.team));
  return { teams, selected:teams.find(t=>t.team===current.focus.code) };
}

export function moversDownload(search: URLSearchParams) {
  const options: Choices = {};
  for (const key of ["season", "metric", "min", "team", "by", "order"]) {
    if (search.getAll(key).length > 1) return null;
    options[key] = search.get(key) ?? undefined;
  }
  const report = movers(options);
  if (!report) return null;
  const { prior, current, rows, sort, order, link } = report;
  if (search.has("detail")) {
    if (search.getAll("detail").length !== 1 || search.get("detail") !== "breadth") return null;
    const data = csv(breadth(report).teams.flatMap(t=>t.results.map(({label,digits,...result})=>({
      team:t.team, start_year:prior.year, end_year:current.year, minimum_games:Number(current.min),
      ...result, measure:label, display_decimals:digits, measures_improved:t.improved, ranks_gained:t.gained,
      report:SITE+link({team:t.team,metric:result.metric})+"#results",
      start_source:prior.source.url, start_sha256:prior.source.digest,
      end_source:current.source.url, end_sha256:current.source.digest, attribution:"ESPN via SportsDataverse", license,
    }))));
    return { data, name:["nba",prior.year,current.year,current.min+"gp","breadth"].join("-")+".csv" };
  }
  const data = csv(rows.map(r => ({
    team: r.code, metric: current.key, minimum_games: Number(current.min), ranked_by: sort, order, change_rank: r.rank,
    start_year: prior.year, start_games: r.start.games, start_value: r.start.value, start_rank: r.from,
    end_year: current.year, end_games: r.end.games, end_value: r.end.value, end_rank: r.to,
    change: r.delta, relative_pct: r.relative, places_gained: r.places, report: SITE + link(),
    start_source: prior.source.url, start_sha256: prior.source.digest,
    end_source: current.source.url, end_sha256: current.source.digest, attribution: "ESPN via SportsDataverse", license,
  })));
  return { data, name: ["nba", prior.year, current.year, current.key, current.min + "gp", sort, order].join("-") + ".csv" };
}
