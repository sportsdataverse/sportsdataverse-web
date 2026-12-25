// The Data API and proxy use one value per key. Compare the wire keys so
// different operators on a single column (e.g. a range) remain valid.
export const QUERY_RESERVED = new Set(["schema", "table", "select", "order", "limit", "offset", "cursor"]);
const reservedFilters = new Set([...QUERY_RESERVED, "format"]);

export function duplicateKeys(keys: Iterable<string>) {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  }
  return duplicates;
}

export function invalidFilterKeys(filters: { column: string; op: string; value: string }[]) {
  const keys = filters.filter(f => f.column && f.value !== "").map(f => f.column + f.op);
  return new Set([...duplicateKeys(keys), ...keys.filter(key => reservedFilters.has(key) || key.startsWith("grid."))]);
}
