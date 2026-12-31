import { tally, type Line } from "./standings.ts";

type Game = Line & { rest: string };
const dimensions = ["Opponent", "Opponent and venue", "Opponent, venue and rest"];
export const cap = 1.5;

function estimate(games: Game[], first: string, level: number, capped = false) {
  const byGroup = new Map<string, { a: Game[]; b: Game[] }>();
  for (const g of games) {
    const key = [g.opponent, g.side, g.rest].slice(0, level + 1).join(" · ");
    const group = byGroup.get(key) ?? { a: [], b: [] };
    (g.code === first ? group.a : group.b).push(g);
    byGroup.set(key, group);
  }
  const cells = [...byGroup.entries()].sort(([a],[b]) => a.localeCompare(b)).map(([group, {a, b}]) => {
    const left = tally(a), right = tally(b);
    const mass = (left.count + right.count) / 2;
    const smaller = Math.min(left.count, right.count);
    return { group, left, right, mass: smaller ? (capped ? Math.min(mass, cap * smaller) : mass) : 0 };
  });
  const total = cells.reduce((sum,c) => sum + c.mass, 0);
  const rows = cells.map(({group, left, right, mass}) => {
    const weight = total ? mass / total : 0;
    return { group, weight, first_n: left.count, second_n: right.count,
      first_average: left.margin, second_average: right.margin,
      first_contribution: weight ? weight * left.margin! : 0,
      second_contribution: weight ? weight * right.margin! : 0 };
  });
  function effective(key: "first_n" | "second_n") {
    return total ? 1 / rows.reduce((sum,r) => sum + (r.weight ? r.weight ** 2 / r[key] : 0), 0) : null;
  }
  const a = total ? rows.reduce((sum,r) => sum + r.first_contribution, 0) : null;
  const b = total ? rows.reduce((sum,r) => sum + r.second_contribution, 0) : null;
  return { dimension: dimensions[level], capped, rows, a, b, gap: total ? a! - b! : null,
    firstEffective: effective("first_n"), secondEffective: effective("second_n") };
}

export function scheduleWeights(games: Game[], first: string) {
  const left = tally(games.filter(g => g.code === first)), right = tally(games.filter(g => g.code !== first));
  const raw = left.count && right.count ? left.margin! - right.margin! : null;
  const opponent = estimate(games,first,0), venue = estimate(games,first,1);
  const full = estimate(games,first,2), limited = estimate(games,first,2,true);
  // Isolate rest mix on identical support. Recompute venue weights after dropping
  // cells without coverage for both teams, so missing groups don't masquerade as mix.
  const supported = new Set(full.rows.filter(row => row.weight).map(row => row.group));
  const common = games.filter(g => supported.has([g.opponent,g.side,g.rest].join(" · ")));
  const baseline = estimate(common,first,1);
  const restMix = baseline.gap !== null && full.gap !== null ? baseline.gap - full.gap : null;
  const omissions = [...new Set(games.map(g => g.opponent))].flatMap(code => {
    const gap = estimate(games.filter(g => g.opponent !== code),first,2).gap;
    return gap === null || full.gap === null ? [] : [{ code, gap, change: gap - full.gap }];
  }).sort((a,b) => Math.abs(b.change) - Math.abs(a.change) || a.code.localeCompare(b.code));
  return { left, right, raw, models: [opponent, venue, full, limited], baseline: baseline.gap, restMix, omissions };
}

export function weightReceipt(data: ReturnType<typeof scheduleWeights>) {
  const largest = data.omissions[0];
  return data.models.flatMap(m => m.rows.map(row => ({
    dimension: m.dimension, cap_before_rescaling: m.capped ? cap : null, ...row,
    first_raw: data.left.margin, second_raw: data.right.margin, raw_gap: data.raw,
    first_adjusted: m.a, second_adjusted: m.b, adjusted_gap: m.gap,
    first_effective_n: m.firstEffective, second_effective_n: m.secondEffective,
    common_venue_gap: data.baseline, rest_mix: data.restMix, largest_joint_omission: largest?.code ?? null,
    joint_gap_without: largest?.gap ?? null, joint_gap_change: largest?.change ?? null,
  })));
}
