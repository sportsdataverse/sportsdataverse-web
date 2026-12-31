import { coverageTrends, type CoverageTrend } from "./coverageTrends.ts";
import { csv } from "./csvRows.ts";
import { license } from "./publicData.ts";
import type { CoverageParams } from "./coverageView.ts";

export const categories = {
  all: "All cells", shifted: "Different directions", decline: "Declines",
  volume: "Volume only", zeroes: "Recorded zeroes", unknown: "No comparison",
};
type Mode = keyof typeof categories;
export type TrendParams = CoverageParams & { mode?: string | string[]; page?: string | string[] };
const matches: Record<Mode, (row: CoverageTrend) => boolean> = {
  all: () => true, shifted: r => !!r.change?.shifted, decline: r => r.change?.movement === "Decline",
  volume: r => r.change?.movement === "Volume only", zeroes: r => !!r.current.audit?.zeroes, unknown: r => !r.change,
};

export function auditSelection(query: TrendParams) {
  const data = coverageTrends(query);
  const mode = query.mode ?? "all";
  if (!data || typeof mode !== "string" || !Object.hasOwn(categories, mode)) return null;
  const page = query.page ?? "1";
  if (typeof page !== "string" || !/^[1-9]\d?$/.test(page)) return null;
  const matrix = new URL(data.matrix);
  const base = matrix.pathname + "/trends";
  function link(next: string, index = 1, download = false) {
    const params = new URLSearchParams(matrix.search);
    params.set("mode", next);
    if (index > 1) params.set("page", String(index));
    return base + (download ? "/audit.csv?" : "?") + params;
  }
  const pagesize = 10;
  const rows = data.rows.filter(matches[mode as Mode]);
  const pages = Math.max(1, Math.ceil(rows.length / pagesize));
  const current = Number(page);
  if (current > pages) return null;
  const options = (Object.keys(categories) as Mode[]).map(key => ({
    key, title: categories[key], count: data.rows.filter(matches[key]).length, path: link(key),
  }));
  return {
    rows, options, mode, current, pages, comparison: data.filters.compare, back: matrix.pathname + matrix.search,
    download: link(mode, 1, true), shown: rows.slice((current - 1) * pagesize, current * pagesize),
    previous: current > 1 ? link(mode, current - 1) : null, next: current < pages ? link(mode, current + 1) : null,
  };
}

export function trendCsv(search: URLSearchParams) {
  if ([...search.keys()].some(k => search.getAll(k).length !== 1)) return null;
  const result = auditSelection(Object.fromEntries(search));
  if (!result?.rows.length) return null;
  return csv(result.rows.map(({ slug, field, current, prior, change }) => ({
    dataset: slug, field, season: current.year, rows: current.total, populated: current.populated,
    missing: current.missing, zeroes: current.audit?.zeroes ?? null,
    nonfinal: current.audit?.nonfinal ?? null, invalid: current.audit?.invalid ?? null,
    excluded_zeroes: current.audit?.excludedZeroes ?? null, usable: current.usable,
    baseline: prior?.year ?? null, baseline_rows: prior?.total ?? null,
    baseline_populated: prior?.populated ?? null, baseline_missing: prior?.missing ?? null,
    baseline_zeroes: prior?.audit?.zeroes ?? null, baseline_usable: prior?.usable ?? null,
    row_change: change?.rowDelta ?? null, usable_change: change?.usableDelta ?? null,
    volume_effect: change?.volumeEffect ?? null, rate_effect: change?.rateEffect ?? null,
    presence_pp: change?.presencePoints ?? null, usable_pp: change?.ratePoints ?? null,
    movement: change?.movement ?? "Unavailable", different_directions: change?.shifted ?? null,
    source: current.source, sha256: current.sha256, baseline_source: prior?.source ?? null,
    baseline_sha256: prior?.sha256 ?? null, attribution: "ESPN via SportsDataverse", license,
  })));
}
