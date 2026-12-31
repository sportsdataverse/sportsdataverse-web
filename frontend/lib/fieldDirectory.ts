import { datasets, license } from "./publicData.ts";
import { fields, seasons, type Dataset } from "./catalogView.ts";
import { availability } from "./availability.ts";
import { releaseLinks } from "./qualityView.ts";
import { SITE } from "./metadata.ts";
import { csv } from "./workspaceQuery.ts";
import counts from "../content/publicCoverage.json" with { type: "json" };

const coverage = availability(counts);
export const dictionary = datasets.flatMap(d => d.definitions.flatMap(def => {
  const cells = coverage.find(row => row.slug === d.slug && row.field === def.Field)!.cells;
  return d.releases.map(r => {
    const cell = cells.find(c => c.year === r.year)!;
    const sample = r.sample.map(row => row[def.Field]).find(v => v != null && String(v).trim());
    const links = releaseLinks({ slug: d.slug, year: r.year });
    return {
      field: def.Field, type: def.Type, definition: def.Definition, example: sample ?? null,
      dataset: d.slug, title: d.title, league: d.league, grain: d.grain, season: r.year,
      role: d.keys.includes(def.Field) ? "Key component" : "Other field",
      status: cell.status, populated: cell.populated, missing: cell.missing, total: cell.total,
      percent: cell.percent, catalog: links.catalog, coverage: links.coverage + "&field=" + def.Field,
      verify: links.path, source: r.url, sha256: r.sha256,
    };
  });
}));

export const emptyDirectory = { field: "", dataset: "", season: "", type: "", role: "", status: "", compare: "" };
export type Directory = typeof emptyDirectory;
export type DirectoryParams = Partial<Record<keyof Directory, string | string[]>>;

const slugs = datasets.map(d => d.slug);
export const fieldOptions: Record<keyof Directory, string[]> = {
  field: fields, dataset: slugs, compare: slugs, season: seasons.map(String),
  type: [...new Set(dictionary.map(r => r.type))].sort(),
  role: ["Key component", "Other field"],
  status: [...new Set(dictionary.map(r => r.status))].sort(),
};

export function directorySelection(params: DirectoryParams): Directory | null {
  const next = { ...emptyDirectory };
  for (const key of Object.keys(next) as (keyof Directory)[]) {
    const raw = params[key];
    if (raw === undefined) continue;
    if (typeof raw !== "string" || !fieldOptions[key].includes(raw)) return null;
    next[key] = raw;
  }
  if (next.compare && (!next.dataset || next.dataset === next.compare)) return null;
  return next;
}

// Search words stay in the browser. Only validated catalog choices belong in links.
export function directoryPath(filters: Directory) {
  const params = new URLSearchParams();
  for (const key of Object.keys(emptyDirectory) as (keyof Directory)[]) {
    if (filters[key]) params.set(key, filters[key]);
  }
  return "/data/fields" + (params.size ? "?" + params : "");
}

export function directoryResults(filters: Directory, text: string) {
  const { dataset, field, season, type, role, status } = filters;
  const query = text.trim().toLowerCase();
  const exact = fields.find(f => f === query);
  const words = query.split(/[_\s]+/).filter(Boolean);
  return dictionary.filter(r =>
    (!dataset || r.dataset === dataset) && (!field || r.field === field) &&
    (!season || String(r.season) === season) && (!type || r.type === type) &&
    (!role || r.role === role) && (!status || r.status === status) &&
    (exact ? r.field === exact : words.every(word => [r.field, r.definition, r.league].join(" ").toLowerCase().includes(word))));
}

export function schemaOverlap(left: Dataset, right: Dataset, season: string) {
  const shared = left.fields.filter(f => right.fields.includes(f));
  const years = left.releases.map(r => r.year).filter(year =>
    (!season || String(year) === season) && right.releases.some(r => r.year === year));
  const risk = !years.length ? "No published season in common for this selection."
    : left.league !== right.league ? "Different leagues can reuse player and team names. Keep league identity separate."
    : shared.every(f => f === "season") ? "A season alone cannot identify a game, team or player."
    : "A team can have many players and many statistics. Joining on team and season can multiply rows.";
  return {
    years, shared, risk,
    leftOnly: left.fields.filter(f => !shared.includes(f)),
    rightOnly: right.fields.filter(f => !shared.includes(f)),
  };
}

export function directoryCsv(rows: typeof dictionary) {
  return csv(rows.map(r => ({
    ...r, catalog: SITE + r.catalog, coverage: SITE + r.coverage, verify: SITE + r.verify,
    attribution: "ESPN via SportsDataverse", license,
  })));
}

/** Compare verified counts independently of sample values and rounded labels. */
export function fieldChanges(slug: string, from: number, to: number) {
  if (from >= to) return [];
  const fields = dictionary.filter(r => r.dataset === slug);
  return fields.filter(r => r.season === from).flatMap(a => {
    const b = fields.find(r => r.season === to && r.field === a.field);
    if (!b) return [];
    const change = a.populated === null || b.populated === null || !a.total || !b.total ? null :
      100 * (b.populated * a.total - a.populated * b.total) / (a.total * b.total);
    return [{
      dataset: slug, field: a.field, role: a.role, type: a.type, from, to,
      before: a.populated, before_total: a.total, after: b.populated, after_total: b.total,
      difference_pp: change,
      movement: change === null ? "Unknown" : change < 0 ? "Lower" : change > 0 ? "Higher" : "Level",
      extra_missing: a.missing === null || b.missing === null ? null : b.missing - a.missing,
      start_sha256: a.sha256, end_sha256: b.sha256, start_source: a.source, end_source: b.source,
      start_check: SITE + a.coverage, end_check: SITE + b.coverage, attribution: "ESPN via SportsDataverse", license,
    }];
  }).sort((a, b) => (a.difference_pp ?? 101) - (b.difference_pp ?? 101));
}
