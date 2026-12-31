import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { leagueSample, samples, tally, years, type Line } from "./standings.ts";
import { csv } from "./workspaceQuery.ts";
import { matrixInfluence } from "./matrixInfluence.ts";

export type MatrixSearch = Record<string, string | string[] | undefined>;
export const matrixFilters = {
  season: years, sample: samples, min: ["1", "2", "3", "4", "5"],
  show: ["Record", "Mean margin", "Games"],
};
export const columns = Array.from({ length: 6 }, (_, i) => sqlTeams.slice(i * 5, i * 5 + 5));

function matchups(team: typeof sqlTeams[number], games: Line[], min: number) {
  const groups = new Map(sqlTeams.map(t => [t.code, [] as Line[]]));
  for (const g of games) if (g.code === team.code) groups.get(g.opponent)!.push(g);
  const cells = new Map(sqlTeams.map(({ code }) => {
    const meetings = groups.get(code)!;
    const stats = tally(meetings);
    const result = meetings.length < min ? null :
      stats.wins > stats.losses ? "Ahead" : stats.wins < stats.losses ? "Behind" : "Even";
    return [code, { code, meetings, result, ...stats }];
  }));
  const qualified = [...cells.values()].filter(c => c.result);
  const ahead = qualified.filter(c => c.result === "Ahead").length;
  const behind = qualified.filter(c => c.result === "Behind").length;
  return { ...team, cells, qualified, ahead, behind, even: qualified.length - ahead - behind, net: ahead - behind };
}

export function teamMatrix(search: MatrixSearch | URLSearchParams) {
  const read = (key: string, fallback: string) => {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    return Array.isArray(raw) ? raw.length > 1 ? null : raw[0] ?? fallback : raw ?? fallback;
  };
  const team = read("team", "BOS"), other = read("other", "NY");
  const season = read("season", "2025"), through = read("through", "");
  const sample = read("sample", "All"), min = read("min", "1"), show = read("show", "Record");
  if (!team || !other || team === other || !season || !sample || through === null ||
    !show || !matrixFilters.show.includes(show) || !min || !matrixFilters.min.includes(min)) return null;
  const window = leagueSample(season, sample, through);
  if (!window) return null;
  const games = window.games.filter(g => g.date <= window.through);
  const all = sqlTeams.map(t => matchups(t, games, Number(min)));
  const active = all.filter(r => r.qualified.length)
    .sort((a,b) => b.net - a.net || a.code.localeCompare(b.code));
  const rows = [...active, ...all.filter(r => !r.qualified.length)].map(r => ({
    ...r, rank: r.qualified.length ? active.findIndex(a => a.net === r.net) + 1 : null,
  }));
  const focus = rows.find(r => r.code === team), opponent = rows.find(r => r.code === other);
  if (!focus || !opponent) return null;
  const group = columns.find(c => c.some(t => t.code === other))!;
  const filters = { team, other, season, through, sample, min, show };
  const query = (patch: Partial<typeof filters> = {}) =>
    new URLSearchParams({ ...filters, through: window.through, ...patch });
  return {
    filters, rows, focus, opponent, cell: focus.cells.get(other)!, group, query,
    influence: matrixInfluence(focus, rows),
    first: window.first, end: window.end, cutoff: window.through, source: window.source, ranked: active.length,
  };
}

export function matrixCsv(params: URLSearchParams) {
  const report = teamMatrix(params);
  if (!report || params.getAll("detail").length > 1) return null;
  const { rows, filters, cutoff, query, source, cell } = report;
  const credit = { season: filters.season, through: cutoff, sample: filters.sample, minimum_games: filters.min,
    report: SITE + "/data/matrix?" + query(), source: source.url, sha256: source.sha256,
    attribution: "ESPN via SportsDataverse", license };
  if (params.has("detail")) {
    if (params.get("detail") === "influence" && report.influence.rows.length) {
      return csv(report.influence.rows.map(row => ({
        team: filters.team, rank: report.focus.rank, net: report.focus.net, mean_margin: report.influence.margin,
        ...row, ...credit,
      })));
    }
    if (params.get("detail") !== "games" || !cell.count) return null;
    return csv(cell.meetings.map(g => ({
      team: g.code, opponent: g.opponent, date: g.date, designation: g.side, scored: g.scored,
      allowed: g.allowed, margin: g.scored - g.allowed, qualifies: !!cell.result,
      game: SITE + "/data/lookup?record=" + g.ref + "#record", ...credit,
    })));
  }
  return csv(rows.flatMap(r => [...r.cells.values()].filter(c => c.code !== r.code).map(c => ({
    team: r.code, opponent: c.code, games: c.count, wins: c.wins, losses: c.losses, ties: c.ties,
    mean_margin: c.margin, matchup: c.result ?? (c.count ? "Below minimum" : "No games"),
    team_rank: r.rank, ahead: r.ahead, even: r.even, behind: r.behind, net: r.net, ...credit,
  }))));
}
