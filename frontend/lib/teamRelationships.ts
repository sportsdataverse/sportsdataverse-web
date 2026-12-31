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

/** Recompute ranks after each omission. The archived sample has at most 30 teams. */
export function relationshipSensitivity({ rows, summary }: NonNullable<ReturnType<typeof relationships>>) {
  function omit(a: number, b?: number) {
    const kept = rows.filter((_, i) => i !== a && i !== b);
    const x = kept.map(r => r.x), y = kept.map(r => r.y);
    const pearson = correlation(x, y), spearman = rankCorrelation(x, y);
    const shift = (value: number | null, base: number | null) =>
      value === null || base === null ? null : value - base;
    const reversal = (value: number | null, base: number | null) =>
      value === null || base === null ? null : value * base < 0;
    return {
      first: rows[a].code, second: b === undefined ? null : rows[b].code, remaining: kept.length,
      pearson_after: pearson, pearson_change: shift(pearson, summary.pearson),
      pearson_reversed: reversal(pearson, summary.pearson),
      spearman_after: spearman, spearman_change: shift(spearman, summary.spearman),
      spearman_reversed: reversal(spearman, summary.spearman),
    };
  }
  const singles = rows.map((_, i) => omit(i));
  const pairs = rows.flatMap((_, i) => rows.slice(i + 1).map((_, j) => omit(i, i + 1 + j)));
  function describe(tests: typeof singles, method: "pearson" | "spearman") {
    const valid = tests.flatMap(t => {
      const value = t[`${method}_after`], change = t[`${method}_change`];
      return value === null || change === null ? [] : [{ ...t, value, change }];
    });
    const values = valid.map(t => t.value);
    return {
      method, valid: valid.length, total: tests.length,
      low: values.length ? Math.min(...values) : null, high: values.length ? Math.max(...values) : null,
      reversed: valid.filter(t => t[`${method}_reversed`]).length,
      largest: valid.sort((a,b) => Math.abs(b.change) - Math.abs(a.change))[0],
    };
  }
  const groups = [singles, pairs].map(tests => [describe(tests, "pearson"), describe(tests, "spearman")]);
  return { singles, pairs, groups };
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
  if (search.has("detail")) {
    if (search.getAll("detail").length !== 1 || search.get("detail") !== "sensitivity") return null;
    const { singles, pairs } = relationshipSensitivity(result);
    const data = csv([...singles, ...pairs].map(row => ({ ...row, ...summary })));
    return { data, name: "nba-" + summary.year + "-sensitivity.csv" };
  }
  const data = csv(rows.map(p => ({
    team:p.code, games:p.games, x_value:p.x, y_value:p.y, pearson_without_team:p.without,
    absolute_shift:p.influence, ...summary,
  })));
  return { data, name:["nba",summary.year,summary.x,summary.y,summary.minimum_games + "gp"].join("-") + ".csv" };
}
