import type { TrendSport } from "../../content/trends.ts";
import {
  assertGroupKeys, assertGroupsJoin, formatValue, MAX_TRENDS_TEAMS, rankLabel,
  teamGroups, wideToSeries, type LeagueRows, type TeamGroup,
} from "./trends.ts";

/** x is a season (long sources) or a week within one season (weekly ones).
 *  `rank` is the producer rank's label ("#12 of 136"), where the row has one. */
export type TrendPoint = { x: number; value: number; display: string; rank?: string | null };

const sq = (s: string) => `'${s.replace(/'/g, "''")}'`;
export const qi = (s: string) => `"${s.replace(/"/g, '""')}"`;

type Inputs = {
  sport: TrendSport;
  seasonAssets: string[];
  listAsset: string;
  lastWeek: number;
  stat: string;
  nameOf: ReadonlyMap<string, string> | null;
  proxyUrl: (release: { tag: string }, asset: string) => string;
};

/** Bind all reads to one render's selection. The caller owns cancellation and UI state. */
export function trendQueries({ sport, seasonAssets, listAsset, lastWeek, stat, nameOf, proxyUrl }: Inputs) {
  type RunQuery = (typeof import("./duckdb.ts"))["runQuery"];

  /** Every season file (long sources), read as one. */
  const longSrc = () =>
    `read_parquet([${seasonAssets.map((a) => `'${proxyUrl(sport, a)}'`).join(", ")}], union_by_name=true)`;
  /** A weekly source's played weeks only: the forward-filled tail is not charted. */
  const playedWeeks = (xCol: string) => (Number.isFinite(lastWeek) ? `${qi(xCol)} <= ${lastWeek}` : "TRUE");

  /**
   * The league per x, over the same file(s) as the lines and every team in
   * them (D-I teams only for a `groups` source): mean, sd and n of the stat's
   * finite values (GROUP BY week, or season for the long files after
   * filtering to the stat's rows), and the teams with any value there, the
   * "of" of a rank. The producer ranks an inf too, and ranks null-stat teams
   * last, so "of" is count(stat): not the finite n, not count(rank). Every
   * aggregate is CAST: DuckDB-WASM hands a HUGEINT/BIGINT back as an object or
   * a BigInt, not a number.
   */
  async function leagueRows(runQuery: RunQuery): Promise<LeagueRows> {
    const c = sport.cols;
    // stddev_samp raises "out of range" on an inf (Miami (OH)'s
    // available_yards_pct_off, 2025 weeks 1-3); a NaN would poison the mean.
    const finite = (v: string) => `FILTER (WHERE isfinite(CAST(${v} AS DOUBLE)))`;
    const aggs = (v: string) =>
      `CAST(avg(${v}) ${finite(v)} AS DOUBLE), CAST(stddev_samp(${v}) ${finite(v)} AS DOUBLE),
       CAST(count(${v}) ${finite(v)} AS INTEGER), CAST(count(${v}) AS INTEGER)`;
    let sql: string;
    let seasons: number[] | undefined;
    if (sport.format === "wide") {
      const [xCol, v] = [c.week ?? c.season, qi(stat)];
      sql = `SELECT ${qi(xCol)}, ${aggs(v)} FROM read_parquet('${proxyUrl(sport, listAsset)}')
       WHERE ${playedWeeks(xCol)} GROUP BY 1 HAVING count(${v}) ${finite(v)} > 0`;
    } else {
      let inGroups = "";
      if (sport.groups.d1Band) {
        const groups = `read_parquet('${proxyUrl(sport.groups, sport.groups.members)}')`;
        const meta = await runQuery(
          `SELECT * FROM (SELECT typeof(team_id), typeof(${qi(c.season)}) FROM ${longSrc()} LIMIT 1),
           (SELECT any_value(typeof(team_id)), any_value(typeof(season)), string_agg(DISTINCT CAST(season AS VARCHAR), ',') FROM ${groups})`,
          1
        );
        const [fileTeam, fileSeason, groupsTeam, groupsSeason, listed] = meta.rows[0] ?? [];
        assertGroupsJoin({
          fileTeam: fileTeam ?? "",
          fileSeason: fileSeason ?? "",
          groupsTeam: groupsTeam ?? "",
          groupsSeason: groupsSeason ?? "",
        });
        seasons = (listed ?? "").split(",").filter(Boolean).map(Number);
        inGroups = ` AND EXISTS (SELECT 1 FROM ${groups} g WHERE g.team_id = CAST(t.team_id AS VARCHAR) AND g.season = t.${qi(c.season)})`;
      }
      sql = `SELECT t.${qi(c.season)}, ${aggs("t.value")} FROM ${longSrc()} t
       WHERE t.${qi(c.stat ?? "stat_name")} = ${sq(stat)} AND isfinite(t.value)${inGroups} GROUP BY 1`;
    }
    const res = await runQuery(sql, 1000);
    return {
      rows: res.rows.map((r) => ({
        x: Number(r[0]),
        mean: Number(r[1] ?? NaN), // Number(null) would be a silent 0
        sd: r[2] == null ? null : Number(r[2]),
        n: Number(r[3]),
      })),
      of: new Map(res.rows.map((r) => [Number(r[0]), Number(r[4])])),
      seasons,
    };
  }

  /** Long files: every season file, one stat's rows, x = season. Row caps
   *  scale with the teams: a conference's panels read up to 18 in one query. */
  async function longPoints(runQuery: RunQuery, teams: string[]): Promise<Map<string, TrendPoint[]>> {
    const c = sport.cols;
    const res = await runQuery(
      `SELECT ${qi(c.team)}, ${qi(c.season)}, value, display_value FROM ${longSrc()}
       WHERE ${qi(c.team)} IN (${teams.map(sq).join(", ")}) AND ${qi(c.stat ?? "stat_name")} = ${sq(stat)} AND value IS NOT NULL
       ORDER BY ${qi(c.season)}`,
      200 * Math.max(teams.length, MAX_TRENDS_TEAMS)
    );
    const idx = (name: string) => res.columns.indexOf(name);
    const byTeam = new Map<string, TrendPoint[]>();
    for (const r of res.rows) {
      const team = r[idx(c.team)] ?? "";
      const points = byTeam.get(team) ?? [];
      points.push({
        x: Number(r[idx(c.season)]),
        value: Number(r[idx("value")]),
        display: r[idx("display_value")] ?? String(r[idx("value")]),
      });
      byTeam.set(team, points);
    }
    return byTeam;
  }

  /** Wide files: one season's file, the stat's own column, x = week. Picks
   *  are names; a names source queries by its release key. A rank in the same
   *  row is labelled against the teams with a value at that week (`of`). */
  async function widePoints(
    runQuery: RunQuery,
    teams: string[],
    rankCol: string | null,
    of: Map<number, number>
  ): Promise<Map<string, TrendPoint[]>> {
    const c = sport.cols;
    const xCol = c.week ?? c.season;
    const keyOf = new Map([...(nameOf ?? [])].map(([k, name]) => [name, k]));
    const keys = teams.flatMap((t) => {
      const k = sport.names ? keyOf.get(t) : t;
      return k === undefined ? [] : [sq(k)];
    });
    if (!keys.length || !listAsset) return new Map();
    const res = await runQuery(
      `SELECT ${qi(c.team)}, ${qi(xCol)}, ${qi(stat)}${rankCol ? `, ${qi(rankCol)}` : ""} FROM read_parquet('${proxyUrl(sport, listAsset)}')
       WHERE ${qi(c.team)} IN (${keys.join(", ")}) AND ${playedWeeks(xCol)}`,
      60 * Math.max(teams.length, MAX_TRENDS_TEAMS)
    );
    const rows = res.rows.map((r) => Object.fromEntries(res.columns.map((col, i) => [col, r[i]])));
    return new Map(
      wideToSeries(rows, xCol, c.team, stat, rankCol).map((s) => [
        nameOf?.get(s.team) ?? s.team,
        s.points.map((p) => ({ ...p, display: formatValue(p.value), rank: rankLabel(p.rank, of.get(p.x)) })),
      ])
    );
  }

  /**
   * The chosen season's conferences or divisions (lib `teamGroups`): each team
   * in the listed file joined to its membership that season, named from the
   * group-seasons file. The key types are asserted first (lib
   * `assertGroupKeys`, the D-I join's rule); NFL abbreviations map through the
   * newest season's `abbr=` notes, counted to prove the map total and 1:1.
   */
  async function groupRows(runQuery: RunQuery): Promise<TeamGroup[]> {
    const g = sport.groups;
    const c = sport.cols;
    const file = `read_parquet('${proxyUrl(sport, listAsset)}')`;
    const members = `read_parquet('${proxyUrl(g, g.members)}')`;
    const k = qi(g.key.col);
    const abbr = g.key.kind === "abbr";
    const abbrMap = `(SELECT regexp_extract(notes, '^abbr=([A-Z]+)$', 1) abbr, team_id id FROM ${members}
       WHERE season = (SELECT max(season) FROM ${members}))`;
    const counts = abbr
      ? `, (SELECT CAST(count(DISTINCT ${k}) AS INTEGER) FROM ${file}),
         (SELECT CAST(count(DISTINCT f.k) AS INTEGER), CAST(count(DISTINCT m.id) AS INTEGER),
                 CAST(count(DISTINCT f.k || ' ' || m.id) AS INTEGER)
          FROM (SELECT DISTINCT ${k} k FROM ${file}) f JOIN ${abbrMap} m ON m.abbr = f.k)`
      : "";
    const meta = await runQuery(
      `SELECT * FROM (SELECT typeof(${k}), typeof(${qi(c.season)}) FROM ${file} LIMIT 1),
       (SELECT any_value(typeof(team_id)), any_value(typeof(season)) FROM ${members}),
       (SELECT bool_and(regexp_full_match(CAST(${k} AS VARCHAR), '[0-9]+')) FROM ${file})${counts}`,
      1
    );
    const [fileTeam, fileSeason, groupsTeam, groupsSeason, digits, keys, mappedKeys, mappedIds, pairs] = meta.rows[0] ?? [];
    // The 2025 and 2026 weekly summaries now ship BIGINT ESPN ids. Require
    // decimal digits too, and keep the original guard for older text releases.
    const numericSummary = sport.key === "cfb_team_summaries_weekly" &&
      fileTeam === "BIGINT" && digits === "true";
    assertGroupKeys({
      kind: numericSummary ? "integer" : g.key.kind,
      fileTeam: fileTeam ?? "",
      fileSeason: fileSeason ?? "",
      groupsTeam: groupsTeam ?? "",
      groupsSeason: groupsSeason ?? "",
      allDigits: digits === "true",
      map: abbr ? { keys: Number(keys), mappedKeys: Number(mappedKeys), mappedIds: Number(mappedIds), pairs: Number(pairs) } : undefined,
    });
    const level = qi(g.level);
    const res = await runQuery(
      `SELECT DISTINCT t.${qi(c.team)}, gm.${level}, coalesce(n.short_name, n.name, gm.${level}) FROM ${file} t
       ${abbr ? `JOIN ${abbrMap} m ON m.abbr = t.${k}` : ""}
       JOIN ${members} gm ON gm.team_id = ${abbr ? "m.id" : `CAST(t.${k} AS VARCHAR)`} AND gm.season = t.${qi(c.season)}
       LEFT JOIN read_parquet('${proxyUrl(g, g.names)}') n ON n.group_id = gm.${level} AND n.season = gm.season
       WHERE gm.${level} IS NOT NULL`,
      5000
    );
    // A names source's rows carry the release key: the picker's name is the team.
    return teamGroups(res.rows.map((r) => ({ team: nameOf?.get(r[0] ?? "") ?? r[0] ?? "", id: r[1] ?? "", name: r[2] ?? "" })));
  }

  return { leagueRows, longPoints, widePoints, groupRows };
}
