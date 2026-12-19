import type { TrendSport } from "../../content/trends.ts";
import { apiRows } from "./queryRun.ts";
import { qi } from "./trendQueries.ts";
import { lastPlayedWeek, releaseKey, statColumns, teamNameLookup } from "./trends.ts";

type RunQuery = typeof import("./duckdb.ts").runQuery;

/** Read dropdown options from one season. DuckDB queries already executing
 * can finish, but a superseded request must not start its next query. */
export async function loadTrendOptions(
  sport: TrendSport,
  url: string,
  runQuery: RunQuery,
  signal: AbortSignal,
) {
  const src = `read_parquet('${url.replace(/'/g, "''")}')`;
  const c = sport.cols;
  const query = async (sql: string, limit: number) => {
    signal.throwIfAborted();
    const result = await runQuery(sql, limit);
    signal.throwIfAborted();
    return result;
  };
  const keys = await query(`SELECT DISTINCT ${qi(c.team)} FROM ${src} WHERE ${qi(c.team)} IS NOT NULL ORDER BY 1`, 1000);
  const teams = keys.rows.map(r => r[0] ?? "").filter(Boolean);
  if (sport.format === "long") {
    const result = await query(`SELECT DISTINCT ${qi(c.stat ?? "stat_name")}, stat_display_name FROM ${src} ORDER BY 2`, 300);
    const stats = result.rows.map(r => ({ name: r[0] ?? "", label: r[1] ?? r[0] ?? "" })).filter(s => s.name);
    return { teams, stats, lookup: null, lastWeek: Infinity };
  }

  const described = await query(`DESCRIBE SELECT * FROM ${src}`, 2000);
  const n = described.columns.indexOf("column_name");
  const t = described.columns.indexOf("column_type");
  const schema = described.rows.map(r => ({ name: r[n] ?? "", type: r[t] ?? "" }));
  const stats = statColumns(schema, c).map(name => ({ name, label: name }));
  let lastWeek = Infinity;
  if (c.week && c.games) {
    // Cast HUGEINT sums so DuckDB-WASM returns a scalar.
    const played = await query(
      `SELECT ${qi(c.week)} w, CAST(sum(${qi(c.games)}) AS BIGINT) g FROM ${src} GROUP BY 1`, 100
    );
    lastWeek = lastPlayedWeek(played.rows.map(r => ({ week: Number(r[0]), gamesTotal: Number(r[1]) })));
  }

  let lookup: Map<string, string> | null = null;
  if (sport.names) {
    const { schema, table, key, name, keyType } = sport.names;
    const rows = await apiRows({ schema, table, select: `${key},${name}`, limit: "5000" }, signal);
    signal.throwIfAborted();
    const ids = teams.map(k => releaseKey(k, keyType));
    const byId = teamNameLookup(ids, rows, sport.names);
    lookup = new Map(teams.map((k, i) => [k, byId.get(ids[i]) ?? k]));
  }
  const labels = lookup ? [...lookup.values()] : teams;
  return { teams: labels.sort((a, b) => a.localeCompare(b)), stats, lookup, lastWeek };
}
