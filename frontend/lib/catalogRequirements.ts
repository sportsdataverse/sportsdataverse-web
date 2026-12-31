import { fields, seasons } from "./catalogView.ts";
import { coverageTrends } from "./coverageTrends.ts";
import { csv } from "./csvRows.ts";
import { SITE } from "./metadata.ts";
import { datasets, license } from "./publicData.ts";
import { releases } from "./publicQuality.ts";
import { releaseLinks } from "./qualityView.ts";
import { planFile, releaseId, releasePlan } from "./releasePlan.ts";

const measurements = coverageTrends({})!.rows;
const archive = releases.map(planFile);
export const requirementsPath = "/data/catalog/requirements";
export const leagues = [...new Set(datasets.map(d => d.league))];
export type Params = Record<string, string | string[] | undefined>;

// Individual field counts tell us neither which rows overlap nor whether gaps are independent.
// At worst every missing value rules out a different row. At best the smallest field fits inside every other.
export function overlap(total: number, counts: (number | null)[], minimum: number) {
  if (!counts.length || !Number.isSafeInteger(total) || total < 0) return null;
  let lower = total, upper = total;
  for (const count of counts) {
    if (count === null || !Number.isSafeInteger(count) || count < 0 || count > total) return null;
    lower = Math.max(0, lower - (total - count));
    upper = Math.min(upper, count);
  }
  return {
    lower, upper, shortfall: Math.max(0, minimum - upper),
    status: lower >= minimum ? "Meets target" : upper < minimum ? "Too few rows" : "Check overlap",
  };
}

export function requirements(params: Params) {
  const { req, league = "all", season = "all", mode = "usable", minimum = "500" } = params;
  if (typeof league !== "string" || (league !== "all" && !leagues.some(l => l === league)) ||
    typeof season !== "string" || (season !== "all" && !seasons.some(y => String(y) === season)) ||
    (mode !== "usable" && mode !== "recorded") ||
    typeof minimum !== "string" || !/^[1-9]\d{0,5}$/.test(minimum)) return null;
  const isDefault = ["league", "season", "mode", "minimum"].every(key => params[key] === undefined);
  const selected = req === undefined ? (isDefault ? ["full_name", "position_abbreviation"] : []) :
    Array.isArray(req) ? req : [req];
  const requested = fields.filter(field => selected.includes(field));
  if (!requested.length || requested.length !== selected.length) return null;
  const query = new URLSearchParams({ league, season, mode, minimum });
  for (const field of requested) query.append("req", field);

  const rows = releases.filter(r => (season === "all" || String(r.year) === season)).flatMap(file => {
    const dataset = datasets.find(d => d.slug === file.slug)!;
    if (league !== "all" && dataset.league !== league) return [];
    const links = releaseLinks(file);
    const details = requested.map(field => {
      const supported = dataset.fields.some(f => f === field);
      const cell = measurements.find(m => m.field === field && m.slug === file.slug &&
        m.current.year === file.year && m.current.sha256 === file.sha256 && m.current.total === file.rows)?.current;
      const recorded = supported ? cell?.populated ?? null : null;
      const usable = supported ? cell?.usable ?? null : null;
      return { field, supported, recorded, usable, count: mode === "usable" ? usable : recorded,
        audit: supported ? links.coverage.replace("/availability?", "/availability/trends?") + "&field=" + field : null };
    });
    const missing = details.filter(d => !d.supported).map(d => d.field);
    const range = overlap(file.rows, details.map(d => d.count), Number(minimum));
    const status = missing.length ? "Missing fields" : range?.status ?? "Unmeasured";
    return [{ file, links, grain: dataset.grain, details, missing, range, status }];
  });
  rows.sort((a,b) => (b.range?.lower ?? -1) - (a.range?.lower ?? -1) ||
    (b.range?.upper ?? -1) - (a.range?.upper ?? -1));
  const eligible = rows.filter(r => r.status === "Meets target");
  const plan = eligible.length ? releasePlan(archive, eligible.map(r => releaseId(r.file))) : null;
  return { rows, plan, requested, league, season, mode, minimum, path: requirementsPath + "?" + query };
}

export function requirementsCsv(search: URLSearchParams) {
  const params: Params = Object.fromEntries(Array.from(new Set(search.keys()), key =>
    [key, search.getAll(key).length === 1 ? search.get(key)! : search.getAll(key)]));
  const report = requirements(params);
  if (!report?.rows.length || (params.detail !== undefined && params.detail !== "fields")) return null;
  return csv(report.rows.flatMap(({ file, grain, details, status, range, missing, links }) => {
    const row = {
      dataset: file.slug, season: file.year, grain, total_rows: file.rows, required: report.requested.join(" "),
      mode: report.mode, target: report.minimum, status, missing_fields: missing.join(" "),
      lower_bound: range?.lower, upper_bound: range?.upper, minimum_shortfall: range?.shortfall,
      sha256: file.sha256, published: file.updated, source: file.url, quality: links.quality,
      attribution: "ESPN via SportsDataverse", license, report: SITE + report.path,
    };
    return params.detail === "fields" ? details.map(d => ({
      ...row, field: d.field, supported: d.supported, recorded: d.recorded, usable: d.usable,
      selected_count: d.count, audit: d.audit && SITE + d.audit,
    })) : [row];
  }));
}
