import { pairGames, pairRules } from "./opponentPairs.ts";
import { scheduleWeights, weightReceipt } from "./scheduleWeights.ts";
import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { leagueSample, tally, type Line } from "./standings.ts";
import { csv } from "./workspaceQuery.ts";

export const minimums = ["1", "2", "3", "4", "5"];
export const orders = ["First team edge", "Second team edge", "Closest", "Most games"];
export type OpponentSearch = Record<string, string | string[] | undefined>;

function group(games: Line[], code: string) {
  const grouped = new Map<string, Line[]>();
  for (const game of games) {
    if (game.code !== code) continue;
    const rows = grouped.get(game.opponent) ?? [];
    rows.push(game);
    grouped.set(game.opponent, rows);
  }
  return grouped;
}

export function commonOpponents(search: OpponentSearch | URLSearchParams) {
  function read(key: string, fallback: string) {
    const raw = search instanceof URLSearchParams ? search.getAll(key) : search[key];
    if (Array.isArray(raw)) return raw.length > 1 ? null : raw[0] ?? fallback;
    return raw ?? fallback;
  }
  const season = read("season", "2025"), sample = read("sample", "All"), cutoff = read("through", "");
  const team = read("team", "BOS");
  const first = sqlTeams.find(t => t.code === team);
  const other = read("other", first?.code === "NY" ? "BOS" : "NY");
  const second = sqlTeams.find(t => t.code === other);
  const min = read("min", "1"), order = read("order", orders[0]), pick = read("pick", "");
  if (!first || !second || first === second || !min || !minimums.includes(min) || !order || !orders.includes(order)
    || !season || !sample || cutoff === null || pick === null) return null;
  const schedule = leagueSample(season, sample, cutoff);
  if (!schedule) return null;
  const { source, through, end } = schedule;
  const rules = pairRules(read, schedule.first, through);
  if (!rules) return null;
  const games = schedule.games.filter(g => g.date <= through);
  const left = group(games, first.code), right = group(games, second.code);
  // Each opponent must qualify for both teams. Head-to-head games are a
  // separate reference series and never contribute to either common sample.
  const rows = sqlTeams.flatMap(t => {
    const a = left.get(t.code), b = right.get(t.code);
    if (!a || !b || a.length < Number(min) || b.length < Number(min)) return [];
    const one = tally(a), two = tally(b);
    return [{ ...t, one, two, a, b, gap: one.margin! - two.margin! }];
  });
  const equal = rows.length ? rows.reduce((n,r) => n + r.gap, 0) / rows.length : null;
  rows.sort((x,y) => {
    const diff = order === "Most games" ? y.a.length + y.b.length - x.a.length - x.b.length
      : order === "Closest" ? Math.abs(x.gap) - Math.abs(y.gap)
      : order === "First team edge" ? y.gap - x.gap : x.gap - y.gap;
    return diff || x.code.localeCompare(y.code);
  });
  const selected = pick ? rows.find(r => r.code === pick) : rows[0];
  if (pick && !selected) return null;
  const head = schedule.all.filter(g => g.date <= through && g.code === first.code && g.opponent === second.code);
  const one = tally(rows.flatMap(r => r.a)), two = tally(rows.flatMap(r => r.b));
  const pooled = rows.length ? one.margin! - two.margin! : null;
  const params = { ...rules, season, team: first.code, other: second.code, sample, min, order, through };
  const query = (changes: Record<string,string> = {}) => new URLSearchParams({ ...params, ...changes });
  return { source, first, second, through, start: schedule.first, end, sample, min, order, query, rows, selected,
    rules, matching: pairGames(rows,schedule.all,through,rules), one, two, equal, pooled, head, direct: tally(head) };
}

// Leave one qualifying opponent out of both clubs' samples. Compare
// displayed gaps at the same two-decimal precision used in the report.
export function marginSensitivity(report: NonNullable<ReturnType<typeof commonOpponents>>) {
  const {rows, equal, pooled, first, second, one, two} = report;
  if (rows.length < 2 || equal === null || pooled === null) return [];
  const edge = (n: number) => Math.abs(n) < 0.005 ? "Even" : n > 0 ? first.code : second.code;
  return rows.map(r => {
    const first_games = one.count-r.one.count;
    const second_games = two.count-r.two.count;
    const firstMargin = (one.scored-one.allowed-r.one.scored+r.one.allowed)/first_games;
    const secondMargin = (two.scored-two.allowed-r.two.scored+r.two.allowed)/second_games;
    const nextEqual = (equal*rows.length-r.gap)/(rows.length-1);
    const nextPooled = firstMargin-secondMargin;
    return {
      opponent:r.code, first_games, second_games,
      equal_gap:nextEqual, equal_change:nextEqual-equal, equal_edge:edge(nextEqual),
      pooled_gap:nextPooled, pooled_change:nextPooled-pooled, pooled_edge:edge(nextPooled),
      equal_edge_changed:edge(nextEqual)!==edge(equal), pooled_edge_changed:edge(nextPooled)!==edge(pooled),
    };
  }).sort((a,b)=>Math.abs(b.equal_change)-Math.abs(a.equal_change)||a.opponent.localeCompare(b.opponent));
}

export function opponentsCsv(search: URLSearchParams) {
  const report = commonOpponents(search);
  if (!report || search.getAll("detail").length > 1) return null;
  const { first, second, source, sample, min, through, query, rows, equal, pooled, head } = report;
  const basis = { season: source.year, through, first: first.code, second: second.code, sample, minimum_each: Number(min) };
  const credit = { source: source.url, sha256: source.sha256, attribution: "ESPN via SportsDataverse", license };
  if (search.has("detail")) {
    const { matching, rules } = report;
    const settings = { ...basis, ...rules, from: rules.from || report.start, report: SITE + "/data/opponents?" + query() + "#matched" };
    if (search.get("detail") === "pairs") {
      return matching.pairs.length ? csv(matching.pairs.map(({a,b,days}) => ({
        ...settings, opponent: a.opponent, days_apart: days, first_id: a.ref, second_id: b.ref,
        first_date: a.date, second_date: b.date, first_role: a.side, second_role: b.side,
        first_rest: a.rest, second_rest: b.rest, first_margin: a.scored - a.allowed,
        second_margin: b.scored - b.allowed, mean_gap: matching.gap, ...credit,
      }))) : null;
    }
    if (search.get("detail") === "weights") {
      const weights = weightReceipt(scheduleWeights(matching.sample,first.code));
      return weights.length ? csv(weights.map(row => ({
        ...settings, population: "Eligible games before date pairing", ...row, ...credit,
      }))) : null;
    }
    if (search.get("detail") === "sensitivity") {
      const checks = marginSensitivity(report);
      return checks.length ? csv(checks.map(d=>({
        ...basis,...d,baseline_equal_gap:equal,baseline_pooled_gap:pooled,
        report:SITE+"/data/opponents?"+query({pick:d.opponent})+"#sensitivity",...credit,
      }))) : null;
    }
    if (search.get("detail") !== "games") return null;
    const evidence = [
      ...rows.flatMap(r => [...r.a, ...r.b].map(g => ({ g, scope: "Common" }))),
      ...head.map(g => ({ g, scope: "Head-to-head" })),
    ];
    if (!evidence.length) return null;
    return csv(evidence.map(({ g, scope }) => ({
      ...basis, scope, sample: scope === "Common" ? sample : "All", minimum_each: scope === "Common" ? Number(min) : null,
      team: g.code, opponent: g.opponent, date: g.date, side: g.side, scored: g.scored, allowed: g.allowed,
      margin: g.scored - g.allowed, record: SITE + "/data/lookup?record=" + g.ref + "#record", ...credit,
    })));
  }
  if (!rows.length) return null;
  return csv(rows.map(r => ({
    ...basis, opponent: r.code, first_games: r.one.count, first_wins: r.one.wins, first_losses: r.one.losses,
    first_ties: r.one.ties, first_mean_margin: r.one.margin, second_games: r.two.count, second_wins: r.two.wins,
    second_losses: r.two.losses, second_ties: r.two.ties, second_mean_margin: r.two.margin, margin_gap: r.gap,
    equal_opponent_gap: equal, pooled_gap: pooled, report: SITE + "/data/opponents?" + query({ pick: r.code }) + "#evidence", ...credit,
  })));
}
