import { cellKind, type parseCsv } from "./csvProfile.ts";
import { csv } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
export const practice = "id,points\nA,12\nB,13\nC,14\nD,14\nE,15\nF,16\nG,18\nH,41\nI,NA\nJ,\nK,pending\nD,14";
export const binCounts = [5, 10, 15, 20] as const;
export type Settings = { field: number; marker: string; unique: boolean; bins: typeof binCounts[number]; factor: 1.5 | 3 };

function numeric(raw: string) {
  if (cellKind(raw, "") !== "Number") return null;
  const value = Number(raw);
  // Reject underflow rather than counting a nonzero decimal as a measured zero.
  return value === 0 && /[1-9]/.test(raw) ? null : value;
}

// Type 7 sample quantiles interpolate between adjacent order statistics.
// Integer percent inputs keep exact ranks exact even when p / 100 rounds.
export function percentile(sorted: number[], p: number) {
  if (!sorted.length || !Number.isInteger(p) || p < 0 || p > 100) return null;
  const rank = (sorted.length - 1) * p;
  const index = Math.floor(rank / 100);
  const remainder = rank % 100;
  if (!remainder) return sorted[index];
  const left = sorted[index], right = sorted[index + 1];
  return remainder <= 50
    ? left + (right - left) * (remainder / 100)
    : right - (right - left) * ((100 - remainder) / 100);
}

export function referenceRank(sorted: number[], raw: string) {
  const score = numeric(raw);
  if (!sorted.length || score === null) return null;
  let below = 0, equal = 0;
  for (const v of sorted) {
    if (v < score) below++;
    else if (v === score) equal++;
  }
  return { below, equal, above: sorted.length - below - equal, atOrBelow: 100 * (below + equal) / sorted.length };
}

function ranges(min: number, max: number, count: number) {
  // Compute from the endpoints, never by accumulating a rounded width.
  // Merge boundaries when adjacent doubles cannot represent a narrower interval.
  const cuts = [min];
  for (let i = 1; i < count; i++) {
    const edge = min + ((max - min) * i) / count;
    if (edge > cuts[cuts.length - 1] && edge < max) cuts.push(edge);
  }
  return cuts.map((from, i) => ({
    bin: i + 1, from, to: cuts[i + 1] ?? max, inclusive_end: i === cuts.length - 1, count: 0,
  }));
}

export function distribution(sheet: Sheet, settings: Settings) {
  const { field, marker, unique, bins, factor } = settings;
  const sorted: number[] = [];
  let missing = 0, other = 0, skipped = 0;
  const records = sheet.rows.map((row, i) => {
    if (unique && sheet.originals[i] !== null) {
      skipped++;
      return "Repeated row";
    }
    const raw = row[field];
    if (!raw.trim() || raw === marker) {
      missing++;
      return "Missing";
    }
    const value = numeric(raw);
    if (value === null) {
      other++;
      return "Other";
    }
    sorted.push(value);
    return value;
  });
  const counts = { numeric: sorted.length, missing, other, skipped };
  if (!sorted.length) return { counts, data: null };
  sorted.sort((a, b) => a - b);
  const q1 = percentile(sorted, 25)!, q3 = percentile(sorted, 75)!;
  const iqr = q3 - q1;
  const low = q1 - factor * iqr, high = q3 + factor * iqr;
  const min = sorted[0], max = sorted[sorted.length - 1];
  const intervals = ranges(min, max, bins);
  let lower = 0, upper = 0;
  const audit = records.map((v, i) => {
    const source_row = i + 1;
    if (typeof v !== "number") return { source_row, bin: null, status: v };
    // Boundary values join the bin on their right, except for the maximum.
    const interval = intervals.find(b => v < b.to || b.inclusive_end)!;
    interval.count++;
    if (v < low) lower++;
    if (v > high) upper++;
    return { source_row, bin: interval.bin, status: v < low ? "Low" : v > high ? "High" : "Inside" };
  });
  let total = 0;
  const histogram = intervals.map(b => {
    total += b.count;
    return { ...b, share_pct: 100 * b.count / sorted.length, cumulative_count: total };
  });
  const summary = {
    field_position: field + 1, marker, unique, ...counts, min, q1, median: percentile(sorted, 50)!,
    q3, max, iqr, factor, low_fence: low, high_fence: high, below: lower, above: upper,
  };
  return { counts, data: { sorted, summary, histogram, audit } };
}

export type Distribution = NonNullable<ReturnType<typeof distribution>["data"]>;

export function summaryCsv(data: Distribution, p: number) {
  return csv([{ ...data.summary, percentile: p, estimate: percentile(data.sorted, p), bin_count: data.histogram.length }]);
}


export function scoreBand(data: Distribution, low: string, high: string, open: boolean) {
  // Computed percentiles can stringify in exponential notation.
  function bound(raw: string) {
    const n = Number(raw);
    return raw.trim() && Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER &&
      /^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) &&
      (n !== 0 || !/[1-9]/.test(raw.split(/e/i)[0])) ? n : null;
  }
  const lower = bound(low), upper = bound(high);
  if (lower === null || upper === null || lower > upper || (open && lower === upper)) return null;
  const values = data.sorted.filter(score => open
    ? score > lower && score < upper
    : score >= lower && score <= upper);
  const below = data.sorted.filter(score => open ? score <= lower : score < lower).length;
  const count = values.length;
  return {
    field_position: data.summary.field_position, marker: data.summary.marker, unique: data.summary.unique,
    lower, upper, include_endpoints: !open, numeric: data.sorted.length, below, count,
    above: data.sorted.length - below - count, share_pct: 100 * count / data.sorted.length,
    min: values.at(0) ?? null, median: percentile(values, 50), max: values.at(-1) ?? null,
    ties_at_bounds: data.sorted.filter(v => v === lower || v === upper).length,
  };
}
