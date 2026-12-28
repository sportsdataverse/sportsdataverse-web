import type { Saved } from "./projects.ts";
import { queryString, type Query } from "./workspaceQuery.ts";

export const defaultFilters = { search: "", project: "", league: "", table: "", sort: "Project", duplicates: false };
export type Filters = typeof defaultFilters;

function source(q: Query) {
  return q.league + "." + q.table;
}

// Mirror the request. An operator without a filter and direction without an order column are inactive.
const conditions = { eq: "=", ne: "≠", lt: "<", lte: "≤", gt: ">", gte: "≥" };
export function describeQuery(q: Query) {
  return {
    Dataset: source(q),
    Filter: q.column ? `${q.column} ${conditions[q.operator]} ${JSON.stringify(q.value.trim())}` : "None",
    Order: q.order ? `${q.order} ${q.descending ? "descending" : "ascending"}` : "Default",
    "Row limit": String(q.limit),
  };
}

export function differences(a: Query, b: Query) {
  const left = describeQuery(a), right = describeQuery(b);
  return (Object.keys(left) as (keyof typeof left)[])
    .filter(key => left[key] !== right[key])
    .map(key => ({ key, left: left[key], right: right[key] }));
}

const byName = new Intl.Collator("en", { numeric: true }).compare;
function options(values: string[]) {
  return [...new Set(values)].sort(byName);
}

export function libraryView(items: Saved[], filters: Filters) {
  const { search, project, league, table, sort, duplicates } = filters;
  const terms = search.trim().toLowerCase().split(/\s+/);
  // Count matches in the entire library, including queries hidden by a project filter.
  const counts = new Map<string, number>();
  const indexed = items.map(item => {
    const key = queryString(item.query);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    return { item, key };
  });
  const visible = indexed.filter(({ item, key }) => {
    const text = [item.project, item.name, source(item.query)].join(" ").toLowerCase();
    return (!project || item.project === project)
      && (!league || item.query.league === league)
      && (!table || item.query.table === table)
      && (!duplicates || counts.get(key)! > 1)
      && terms.every(term => text.includes(term));
  }).sort(({ item: a }, { item: b }) => {
    const primary = sort === "Dataset" ? byName(source(a.query), source(b.query))
      : sort === "Query name" ? byName(a.name, b.name) : 0;
    return primary || byName(a.project, b.project) || byName(a.name, b.name) || a.id.localeCompare(b.id);
  });
  return {
    projects: options(items.map(i => i.project)),
    leagues: options(items.map(i => i.query.league)),
    tables: options(items.filter(i => !league || i.query.league === league).map(i => i.query.table)),
    results: visible.map(({ item, key }) => ({ item, others: counts.get(key)! - 1 })),
  };
}

export function copyRequest(items: Saved[], limit: number, original: Saved, project: string, name: string) {
  project = project.trim();
  name = name.trim();
  if (items.length >= limit) return { error: "No space left. Remove a saved query first." };
  if (!project || !name || project.length > 60 || name.length > 80)
    return { error: "Enter a project (up to 60 characters) and a query name (up to 80 characters)." };
  const destination = project.toLowerCase();
  if (original.project.toLowerCase() === destination) return { error: "Choose a different project for the copy." };
  if (items.some(i => i.project.toLowerCase() === destination && i.name.toLowerCase() === name.toLowerCase()))
    return { error: "That name is in use in the destination project. Choose another name." };
  return { body: { action: "save" as const, project, name, query: original.query } };
}
