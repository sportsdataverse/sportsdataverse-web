/**
 * Explore's SQL builder: turns a dataset source + filter rows into a DuckDB
 * SELECT. Pulled out of ExploreClient.tsx so it's plain, dependency-free
 * logic `node --test` can load directly (see viewState.ts).
 *
 * Security invariant: a filter VALUE reaches the SQL string only through
 * escapeSqlString()/sqlLiteral() (single quotes doubled); a filter COLUMN is
 * interpolated bare as `"${column}"`, which is safe only because every
 * caller has already checked it against viewState.ts's COLUMN pattern
 * (`^[A-Za-z_][\w.]*$`, which forbids quotes) — parseExploreView's
 * splitKey() enforces this for a URL-sourced filter, and the schema-derived
 * filter dropdown only ever offers real DESCRIBE column names. buildSql
 * itself does not re-validate the column: it trusts that contract.
 *
 * The "contains" (ILIKE) branch additionally escapes the value's OWN LIKE
 * wildcards (`\`, `%`, `_`) before wrapping it in the bounding `%...%`, with
 * `ESCAPE '\'` on the clause (DuckDB's LIKE/ILIKE grammar: a value containing
 * a literal `%` or `_` would otherwise itself act as a wildcard — "10%_off"
 * must match only that literal string, not "10XXXoff").
 */
export type Filter = { column: string; op: string; value: string };

function escapeSqlString(value: string): string {
  return value.replace(/'/g, "''");
}

/** Escape a LIKE/ILIKE value's own wildcards so it matches only the literal. */
function escapeLikeWildcards(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

export function sqlLiteral(value: string): string {
  if (/^-?\d+(\.\d+)?$/.test(value.trim())) return value.trim();
  return `'${escapeSqlString(value)}'`;
}

/** The values of a "one of" filter, as the Data API reads `col__in`: commas part them, and one that holds a comma
 *  goes in double quotes ("" is a quote inside). Empty ones are dropped: here a half-typed list still builds SQL. */
export function listValues(value: string): string[] {
  const found = [...value.matchAll(/\s*(?:"((?:[^"]|"")*)"|([^,]*))\s*(?:,|$)/g)];
  return [...new Set(found.map(([, quoted, bare]) => (quoted === undefined ? bare.trim() : quoted.replace(/""/g, '"'))))].filter(Boolean);
}

/** Numbers bare only when every value is one: DuckDB will not mix the two in one list. */
function sqlList(values: string[]): string {
  const bare = values.map(sqlLiteral);
  return (bare.some((v) => v.startsWith("'")) ? values.map((v) => `'${escapeSqlString(v)}'`) : bare).join(", ") || "NULL";
}

export function buildSql(source: string, filters: Filter[], limit: number): string {
  const where = filters
    .filter((f) => f.column && f.value !== "")
    .map((f) =>
      f.op === "contains"
        ? `CAST("${f.column}" AS VARCHAR) ILIKE '%${escapeSqlString(escapeLikeWildcards(f.value))}%' ESCAPE '\\'`
        : f.op === "one of"
          ? `"${f.column}" IN (${sqlList(listValues(f.value))})`
          : `"${f.column}" ${f.op} ${sqlLiteral(f.value)}`
    )
    .join("\n  AND ");
  return [
    `SELECT *`,
    `FROM ${source}`,
    where ? `WHERE ${where}` : null,
    `LIMIT ${Math.max(1, limit)}`,
  ]
    .filter(Boolean)
    .join("\n");
}
