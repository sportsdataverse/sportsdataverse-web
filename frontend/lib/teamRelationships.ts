import { benchmarks, type Choices } from "./teamBenchmarks.ts";
import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { csv } from "./workspaceQuery.ts";

// Midranks preserve ties without favoring one team code over another.
function midranks(values: number[]) {
  return values.map(v => 1 + values.filter(n => n < v).length + (values.filter(n => n === v).length - 1) / 2);
}

export function correlation(x: number[], y: number[]): number | null {
  if (x.length < 2 || x.length !== y.length) return null;
  const mean = (values: number[]) => values.reduce((sum, n) => sum + n, 0) / values.length;
  const mx = mean(x), my = mean(y);
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < x.length; i++) {
    const dx = x[i] - mx, dy = y[i] - my;
    xx += dx * dx;
    yy += dy * dy;
    xy += dx * dy;
  }
  if (!xx || !yy || x.every(v => v === x[0]) || y.every(v => v === y[0])) return null;
  const r = xy / Math.sqrt(xx * yy);
  return Number.isFinite(r) ? Math.max(-1, Math.min(1, r)) : null;
}

export function rankCorrelation(x: number[], y: number[]) {
  return correlation(midranks(x), midranks(y));
}

export function relationships({ season, min, team, x = "avgAssists", y = "avgPoints" }: Choices) {
  const horizontal = benchmarks({ season, min, team, metric:x });
  const vertical = benchmarks({ season, min, team, metric:y });
  if (!horizontal || !vertical || horizontal.key === vertical.key) return null;
  const { year, focus, source } = horizontal;
  // Both measures come from the same complete team rows in the published snapshot.
  const points = horizontal.rows.map(r => ({
    code: r.code, games: r.games, x: r.value, y: vertical.rows.find(t => t.code === r.code)!.value,
  })).sort((a,b) => a.code.localeCompare(b.code));
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const pearson = correlation(xs, ys), spearman = rankCorrelation(xs, ys);
  const rows = points.map((point, i) => {
    const without = correlation(xs.filter((_,j) => j !== i), ys.filter((_,j) => j !== i));
    const influence = pearson === null || without === null ? null : Math.abs(pearson - without);
    return { ...point, without, influence };
  });
  const selected = rows.find(p => p.code === focus.code);
  const strongest = rows.filter(p => p.influence !== null).sort((a,b) => b.influence! - a.influence!)[0];
  const link = (changes: Partial<{ min:string; team:string; x:string; y:string }> = {}) =>
    "/data/relationships?" + new URLSearchParams({ season:String(year), x:horizontal.key, y:vertical.key,
      min:horizontal.min, team:focus.code, ...changes });
  const summary = {
    year, minimum_games:Number(horizontal.min), teams:rows.length, x:horizontal.key, y:vertical.key,
    median_x:horizontal.median, median_y:vertical.median, pearson, spearman,
    focus:focus.code, without_focus:selected?.without ?? null, report:SITE + link(),
    source:source.url, sha256:source.digest, attribution:"ESPN via SportsDataverse", license,
  };
  return { horizontal, vertical, rows, selected, strongest, link, summary };
}

export function relationshipsDownload(search: URLSearchParams) {
  const filters: Choices = {};
  for (const key of ["season", "min", "x", "y", "team"]) {
    if (search.getAll(key).length > 1) return null;
    filters[key] = search.get(key) ?? undefined;
  }
  const result = relationships(filters);
  if (!result) return null;
  const { rows, summary } = result;
  const data = csv(rows.map(p => ({
    team:p.code, games:p.games, x_value:p.x, y_value:p.y, pearson_without_team:p.without,
    absolute_shift:p.influence, ...summary,
  })));
  return { data, name:["nba",summary.year,summary.x,summary.y,summary.minimum_games + "gp"].join("-") + ".csv" };
}
