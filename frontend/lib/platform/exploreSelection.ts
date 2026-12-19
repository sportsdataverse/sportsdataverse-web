/** Resolve picker defaults only for ordinary links. Saved SQL needs every
 * original file, in order, even if a preferred format has since appeared. */
const QUERYABLE = /\.(parquet|csv|csv\.gz)$/i;
const PARTITION = /^(.*?)_(\d{4}(?:_\d{2}|\d{4})?)\.(parquet|csv|csv\.gz)$/i;

function parseAsset(name: string) {
  const match = PARTITION.exec(name);
  return { name, table: match?.[1] ?? name.replace(QUERYABLE, ""), season: match?.[2] ?? "" };
}

export function exploreSelection(
  assets: readonly { name: string }[],
  requested: { table: string; season: string },
  saved?: readonly string[]
) {
  const files = assets.filter(a => QUERYABLE.test(a.name)).map(a => parseAsset(a.name));
  const tables = [...new Set(files.map(f => f.table))].sort();
  const first = saved?.length ? parseAsset(saved[0]) : null;
  const table = first?.table ?? (tables.includes(requested.table) ? requested.table : tables[0] ?? "");
  const candidates = files.filter(f => f.table === table);
  const seasons = [...new Set(candidates.map(f => f.season).filter(Boolean))].sort().reverse();
  const season = first?.season ?? (seasons.includes(requested.season) ? requested.season : seasons[0] ?? "");
  const matches = candidates.filter(f => f.season === season);
  const best = matches.find(f => /\.parquet$/i.test(f.name)) ?? matches[0];
  const names = new Set(files.map(f => f.name));
  const missing = saved?.filter(name => !names.has(name)) ?? [];
  const picked = saved ? (missing.length ? [] : [...saved]) : best ? [best.name] : [];
  return { tables, table, seasons, season, picked, missing };
}
