import { benchmarks, metrics, type Choices } from "./teamBenchmarks.ts";
import { teamWeights } from "./teamWeights.ts";
import { csv } from "./csvRows.ts";
import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";

type Point = { code: string; x: number; y: number };

// Equal coordinates are peers, never blockers. Larger midrank units are better
// for both measures, including inverted turnovers.
export function layers(points: Point[]) {
  const blocks = (a: Point, b: Point) =>
    a.x >= b.x && a.y >= b.y && (a.x > b.x || a.y > b.y);
  const order = points.toSorted((a,b) => b.x - a.x || b.y - a.y);
  const depths = new Map<string, number>();
  return order.map(row => {
    const above = order.filter(other => blocks(other, row));
    const depth = 1 + Math.max(0, ...above.map(r => depths.get(r.code)!));
    depths.set(row.code, depth);
    return {
      code: row.code, depth,
      blockers: above.map(r => r.code).sort(),
      leads: order.filter(r => blocks(row, r)).map(r => r.code).sort(),
    };
  });
}

export const weights = Array.from({ length: 101 }, (_, i) => String(i));
const route = "/data/benchmarks/frontier";
export function frontier(params: Choices) {
  const { season, team, min, metric, share = "50" } = params;
  const first = benchmarks({ season, team, min, metric });
  if (!first || typeof share !== "string" || !weights.includes(share)) return null;
  const partner = params.partner ?? (first.key === "avgTurnovers" ? "avgPoints" : "avgTurnovers");
  if (!metrics.some(([k]) => k === partner) || first.key === partner) return null;
  const second = benchmarks({ season, team, min, metric: partner })!;
  const report = teamWeights({ season, team, min,
    [first.key]: first.ascending ? "-1" : "1", [second.key]: second.ascending ? "-1" : "1" })!;
  const points = report.rows.map(({code, games, parts}) => {
    const a = parts.find(p => p.metric === first.key)!;
    const b = parts.find(p => p.metric === second.key)!;
    return { code, games, x: a.units, y: b.units, valueA: a.value, valueB: b.value };
  });
  const tiers = layers(points);
  // Use integer scores throughout. Rounded presentation never breaks a tie.
  const scenarios = weights.map(w => {
    const scores = points.map(p => p.x * Number(w) + p.y * (100 - Number(w)));
    return scores.map(score => 1 + scores.filter(s => s > score).length);
  });
  const rows = points.map((p,i) => {
    const ranks = scenarios.map(s => s[i]);
    const best = Math.min(...ranks), worst = Math.max(...ranks);
    const bestAt = ranks.flatMap((r, j) => r === best ? [j] : []);
    return { ...p, ...tiers.find(r => r.code === p.code)!, ranks, best, worst, bestAt,
      topFive: ranks.filter(r => r <= 5).length, wins: ranks.filter(r => r === 1).length,
      rank: ranks[Number(share)], shift: ranks[50] - ranks[Number(share)] };
  }).sort((a,b) => a.rank - b.rank || a.code.localeCompare(b.code));
  const selected = rows.find(r => r.code === first.focus.code);
  const link = (patch: Partial<Record<"team"|"share"|"min"|"metric"|"partner",string>> = {}) =>
    route + "?" + new URLSearchParams({ season: String(first.year), min: first.min, team: first.focus.code,
      metric: first.key, partner: second.key, share, ...patch });
  return { first, second, share, rows, selected, link };
}

export function frontierCsv(query: URLSearchParams) {
  if (Array.from(query.keys()).some(k => query.getAll(k).length !== 1)) return null;
  const result = frontier(Object.fromEntries(query));
  if (!result) return null;
  const { first, second, share, rows, selected, link } = result;
  const basis = { season: first.year, minimum_games: Number(first.min), teams: rows.length,
    first_metric: first.key, second_metric: second.key, focus: first.focus.code,
    report: SITE + link(), source: first.source.url, sha256: first.source.digest,
    attribution: "ESPN via SportsDataverse", license };
  if (!query.has("detail")) return csv(rows.map(r => ({
    ...basis, team: r.code, games: r.games, first_value: r.valueA, second_value: r.valueB,
    first_units: r.x, second_units: r.y, tier: r.depth, blocked_by: r.blockers.join(" "),
    dominates: r.leads.join(" "), first_weight_pct: Number(share), rank: r.rank,
    places_gained_vs_equal: r.shift, best: r.best, worst: r.worst,
    first_place_count: r.wins, top_five_count: r.topFive, best_weights_pct: r.bestAt.join(" "),
  })));
  if (query.get("detail") !== "weights" || !selected) return null;
  return csv(selected.ranks.map((rank,i) => ({
    ...basis, first_weight_pct: i, second_weight_pct: 100-i, rank,
    tied_peers: rows.filter(r => r !== selected && r.ranks[i] === rank).length,
    leaders: rows.filter(r => r.ranks[i] === 1).map(r => r.code).sort().join(" "),
    scenario: SITE + link({ share: String(i) }),
  })));
}
