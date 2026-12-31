import { correlation } from "./correlation.ts";

export type Cluster = { key: string; pairs: [number, number][] };
export type Study = {
  unit: "team" | "game"; year: number; population: string; exclude: string; clusters: Cluster[];
  x: string; y: string; source: string; sha256: string; license: string;
};

export const seed = 2080;
export const cap = 2000;
export const minimum = 100;

function coefficient(clusters: Cluster[]) {
  const x: number[] = [], y: number[] = [];
  for (const group of clusters) for (const [a, b] of group.pairs) {
    x.push(a);
    y.push(b);
  }
  return correlation(x, y);
}

function summarize(values: number[], total: number, estimate: number | null) {
  values.sort((a, b) => a - b);
  function quantile(p: number) {
    const at = (values.length - 1) * p;
    const left = Math.floor(at);
    return values[left] + (values[Math.ceil(at)] - values[left]) * (at - left);
  }
  const interval = values.length >= minimum && estimate !== null ? [quantile(0.025), quantile(0.975)] : null;
  return { estimate, valid: values.length, undefinedCount: total - values.length, interval };
}

export function* bootstrap(study: Study, requested: number) {
  if (!Number.isSafeInteger(requested) || requested < minimum) throw new RangeError("Invalid iteration count");
  const { clusters, exclude, ...details } = study;
  const reduced = clusters.filter(c => c.key !== exclude);
  if (new Set(clusters.map(c => c.key)).size !== clusters.length || reduced.length !== clusters.length - 1) {
    throw new RangeError("Invalid cluster or exclusion");
  }
  const iterations = Math.min(requested, cap);
  let state = seed;
  function draw(rows: Cluster[]) {
    // LCG32, sampled with replacement. Preserve every pair in a drawn cluster.
    return coefficient(rows.map(() => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return rows[Math.floor(state / 4294967296 * rows.length)];
    }));
  }
  const full: number[] = [], omitted: number[] = [];
  for (let i = 1; i <= iterations; i++) {
    const a = draw(clusters), b = draw(reduced);
    if (a !== null) full.push(a);
    if (b !== null) omitted.push(b);
    if (i % 50 === 0 && i < iterations) yield i;
  }
  return {
    ...details, exclude, requested, iterations, seed, units: clusters.length,
    method: "Pearson r, 95% percentile cluster bootstrap using linear interpolation and LCG32. At least 100 valid draws.",
    full: summarize(full, iterations, coefficient(clusters)),
    omitted: summarize(omitted, iterations, coefficient(reduced)),
    attribution: "ESPN via SportsDataverse",
  };
}

export type IntervalReport = ReturnType<typeof bootstrap> extends Generator<number, infer R> ? R : never;
