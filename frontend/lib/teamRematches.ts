import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { leagueSample, tally, years, type Line } from "./standings.ts";
import { csv } from "./workspaceQuery.ts";

export type RematchSearch = Record<string, string | string[] | undefined>;
const patterns = ["Both", "Scored more only", "Allowed fewer only", "Neither"];
export const filters = {
  season: years, prior: ["All", "Win", "Loss", "Tie"], switch: ["All", "Changed", "Same"],
  side: ["All", "Home", "Away"], days: ["All", "2", "7", "14", "30", "60"],
  sequence: ["All", "Immediate", "Other games between"],
  outcome: ["All", "Win", "Loss", "Tie"], pattern: ["All", ...patterns],
  movement: ["All", "5", "10", "15", "20", "30"],
  order: ["Newest", "Largest movement", "Shortest wait", "Biggest gain", "Biggest drop"],
};
const margin = (g: Line) => g.scored - g.allowed;
function result(g: Line) {
  return margin(g) > 0 ? "Win" : margin(g) < 0 ? "Loss" : "Tie";
}

// Match before filtering. In a three-game series the middle game is both
// a rematch and the baseline for game three.
function pairGames(games: Line[]) {
  const previous = new Map<string, number>();
  return games.flatMap((game, i) => {
    const j = previous.get(game.opponent);
    previous.set(game.opponent, i);
    if (j === undefined) return [];
    const before = games[j];
    const scoring = game.scored - before.scored;
    const prevention = before.allowed - game.allowed;
    const pattern = scoring > 0 ? (prevention > 0 ? "Both" : "Scored more only")
      : (prevention > 0 ? "Allowed fewer only" : "Neither");
    return [{
      opponent: game.opponent, scoring, prevention, pattern, before, game, prior: result(before), outcome: result(game),
      days: (Date.parse(game.date) - Date.parse(before.date)) / 86400000, intervening: i - j - 1,
      change: game.side === before.side ? "Same" : "Changed", swing: margin(game) - margin(before),
    }];
  });
}

function components(rows: ReturnType<typeof pairGames>) {
  const changes = rows.map(r => r.swing).sort((a,b) => a - b);
  const middle = Math.floor(changes.length / 2);
  return {
    scoring: rows.length ? rows.reduce((n,r) => n + r.scoring, 0) / rows.length : null,
    prevention: rows.length ? rows.reduce((n,r) => n + r.prevention, 0) / rows.length : null,
    median: !changes.length ? null : changes.length % 2 ? changes[middle] : (changes[middle-1] + changes[middle]) / 2,
    unchanged: changes.filter(n => n === 0).length,
  };
}

function summary(rows: ReturnType<typeof pairGames>) {
  const prior = tally(rows.map(r => r.before)), returns = tally(rows.map(r => r.game));
  return {
    prior, returns, ...components(rows),
    swing: rows.length ? rows.reduce((n, r) => n + r.swing, 0) / rows.length : null,
    gains: rows.filter(r => r.swing > 0).length,
    recoveries: rows.filter(r => r.prior === "Loss" && r.outcome === "Win").length,
    repeats: rows.filter(r => r.prior === "Win" && r.outcome === "Win").length,
  };
}

export function teamRematches(search: RematchSearch | URLSearchParams) {
  const read = (key: string, fallback: string) => {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    return Array.isArray(raw) ? raw.length > 1 ? null : raw[0] ?? fallback : raw ?? fallback;
  };
  const team = sqlTeams.find(t => t.code === read("team", "BOS"));
  const opponent = read("opponent", "All"), cutoff = read("through", "");
  if (!team || cutoff === null || !opponent || opponent === team.code ||
    (opponent !== "All" && !sqlTeams.some(t => t.code === opponent))) return null;
  const choices = { season: "2025", prior: "All", switch: "All", side: "All", days: "All", sequence: "All",
    order: "Newest", outcome: "All", pattern: "All", movement: "All" };
  for (const key of Object.keys(choices) as (keyof typeof choices)[]) {
    const value = read(key, choices[key]);
    if (!value || !filters[key].includes(value)) return null;
    choices[key] = value;
  }
  const sample = leagueSample(choices.season, "All", cutoff);
  if (!sample) return null;
  const { through, first, end, source } = sample;
  const schedule = sample.all.filter(g => g.code === team.code && g.date <= through);
  const pairs = pairGames(schedule);
  const { prior, side, days, order, sequence } = choices;
  const pool = pairs.filter(r => (opponent === "All" || r.opponent === opponent)
    && (prior === "All" || r.prior === prior) && (side === "All" || r.game.side === side)
    && (choices.switch === "All" || choices.switch === r.change)
    && (days === "All" || r.days <= Number(days))
    && (choices.outcome === "All" || choices.outcome === r.outcome)
    && (choices.movement === "All" || Math.abs(r.swing) >= Number(choices.movement))
    && (sequence === "All" || (sequence === "Immediate") === (r.intervening === 0)));
  // Hold the other filters fixed so a selected pattern can be compared to its peers.
  const comparison = patterns.flatMap(pattern => {
    const matches = pool.filter(r => r.pattern === pattern);
    return matches.length ? [{ pattern, ...summary(matches) }] : [];
  });
  const rows = pool.filter(r => choices.pattern === "All" || r.pattern === choices.pattern);
  rows.sort((a,b) => (order === "Largest movement" ? Math.abs(b.swing) - Math.abs(a.swing) :
    order === "Shortest wait" ? a.days - b.days :
    order === "Biggest gain" ? b.swing - a.swing :
    order === "Biggest drop" ? a.swing - b.swing : 0) || b.game.date.localeCompare(a.game.date));
  const byOpponent = [...new Set(rows.map(r => r.opponent))].sort().map(code => ({
    code, ...summary(rows.filter(r => r.opponent === code)),
  }));
  const values = { team: team.code, opponent, through: cutoff, ...choices };
  const query = (patch: Record<string,string> = {}) => new URLSearchParams({ ...values, through, ...patch });
  return { values, team, query, through, first, end, source, rows, comparison, poolSize: pool.length, byOpponent, total: summary(rows), available: pairs.length };
}

export function rematchesCsv(params: URLSearchParams) {
  const report = teamRematches(params);
  if (!report?.poolSize || params.getAll("detail").length > 1) return null;
  const { through, source, rows, values, query, byOpponent } = report;
  const credit = { ...values, through, report: SITE + "/data/rematches?" + query(), source: source.url, sha256: source.sha256,
    attribution: "ESPN via SportsDataverse", license };
  if (params.get("detail") === "patterns") return csv(report.comparison.map(r => ({
    group: r.pattern, pairs: r.returns.count, mean_scoring_change: r.scoring,
    mean_reduction_in_points_allowed: r.prevention, mean_change: r.swing, median_change: r.median,
    improved: r.gains, flat: r.unchanged, declined: r.returns.count - r.gains - r.unchanged,
    return_wins: r.returns.wins, return_losses: r.returns.losses, return_ties: r.returns.ties,
    ...credit, pattern: "All", report: SITE + "/data/rematches?" + query({ pattern: "All" }),
    inspect_pairs: SITE + "/data/rematches?" + query({ pattern: r.pattern }) + "#pairs",
  })));
  if (!rows.length) return null;
  if (!params.has("detail")) return csv(rows.map(r => ({
    rival: r.opponent, prior_date: r.before.date, return_date: r.game.date, calendar_days: r.days,
    intervening_games: r.intervening, prior_side: r.before.side, return_side: r.game.side,
    prior_scored: r.before.scored, prior_allowed: r.before.allowed, prior_result: r.prior,
    return_scored: r.game.scored, return_allowed: r.game.allowed, return_result: r.outcome, margin_change: r.swing,
    improvement_pattern: r.pattern, scoring_change: r.scoring, reduction_in_points_allowed: r.prevention,
    prior_game: SITE + "/data/lookup?record=" + r.before.ref + "#record",
    return_game: SITE + "/data/lookup?record=" + r.game.ref + "#record", ...credit,
  })));
  if (params.get("detail") !== "opponents") return null;
  return csv(byOpponent.map(r => ({
    rival: r.code, games: r.returns.count, prior_wins: r.prior.wins, prior_losses: r.prior.losses, prior_ties: r.prior.ties,
    return_wins: r.returns.wins, return_losses: r.returns.losses, return_ties: r.returns.ties, prior_margin: r.prior.margin,
    return_margin: r.returns.margin, mean_change: r.swing, gains: r.gains, median_change: r.median,
    mean_scoring_change: r.scoring, mean_reduction_in_points_allowed: r.prevention, wins_after_loss: r.recoveries,
    wins_after_win: r.repeats, ...credit,
  })));
}
