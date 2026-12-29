import { SITE } from "./metadata.ts";
import { datasets, license, searchCatalog } from "./publicData.ts";

export type Dataset = (typeof datasets)[number];
export type Release = Dataset["releases"][number];
export type Selection = { slug: string; year: string };
type Request = { dataset?: string | string[]; season?: string | string[] };

export const seasons = [...new Set(datasets.flatMap(d => d.releases.map(r => r.year)))].sort((a, b) => b - a);
export const fields = [...new Set(datasets.flatMap(d => d.fields))].sort();

// Reject incomplete, repeated and unavailable release identifiers before rendering a download.
export function catalogSelection({ dataset, season }: Request): Selection | null {
  if (dataset === undefined && season === undefined) return { slug: "", year: "" };
  const entry = datasets.find(d => d.slug === dataset);
  const release = entry?.releases.find(r => String(r.year) === season);
  return entry && release ? { slug: entry.slug, year: String(release.year) } : null;
}

export const emptyFilters = { term: "", league: "", season: "", field: "" };

// A deliberate season change supersedes only standalone year tokens in the search.
export function changeSeason(filters: typeof emptyFilters, year: string, source: "filter" | "panel") {
  const term = year ? filters.term.replace(/(^|\s)\d{4}(?=\s|$)/g, (_, space) => space + year) : filters.term;
  const season = source === "panel" && !filters.season ? "" : year;
  return { ...filters, term, season };
}

export function catalogView({ term, league, season, field }: typeof emptyFilters, selected: Selection) {
  const tokens = term.toLowerCase().split(/\s+/).filter(Boolean);
  const results = searchCatalog(term, league).filter(d =>
    (!field || d.fields.some(f => f === field)) &&
    (!season || (d.releases.some(r => String(r.year) === season) &&
      tokens.every(token => !/^\d{4}$/.test(token) || token === season))));
  const dataset = results.find(d => d.slug === selected.slug) ?? results.at(0);
  const year = season || (selected.slug === dataset?.slug ? selected.year : "");
  const release = dataset?.releases.find(r => String(r.year) === year)
    ?? dataset?.releases.find(r => tokens.includes(String(r.year))) ?? dataset?.releases[0];
  return { results, dataset, release };
}

export function matchingFields(dataset: Dataset, term: string) {
  const tokens = term.toLowerCase().split(/\s+/).filter(Boolean);
  return dataset.definitions.filter(f => tokens.some(token =>
    f.Field.includes(token) || f.Definition.toLowerCase().includes(token))).map(f => f.Field);
}

export function rowChange(selected: number, baseline: number) {
  const difference = selected - baseline;
  return { difference, percent: baseline === 0 ? null : difference / baseline * 100 };
}

export function releaseText(dataset: Dataset, release: Release) {
  const params = new URLSearchParams({ dataset: dataset.slug, season: String(release.year) });
  return {
    link: SITE + "/data/catalog?" + params,
    coveragePath: "/data/availability?" + params,
    citation: [
      "ESPN via SportsDataverse", dataset.league + " " + dataset.title, release.year + " season",
      "Published " + release.updated, release.url, "CC BY 4.0 " + license,
    ].join(" · "),
  };
}
