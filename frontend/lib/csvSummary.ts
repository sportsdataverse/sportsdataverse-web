import { cellKind, type parseCsv } from "./csvProfile.ts";
import { csv } from "./workspaceQuery.ts";

export const scores = "team,venue,points\nNorth,Home,98\nSouth,Away,91\nNorth,Away,90\nSouth,Home,95\nWest,Away,84\nSouth,Home,95\nWest,Home,NA\nNorth,Home,100";
export type Sheet = ReturnType<typeof parseCsv>;
export const measures = ["Mean", "Median", "Sum", "Minimum", "Maximum", "Rows", "Numeric", "Missing", "Other"] as const;
export type Measure = typeof measures[number];
type Settings = { group: number; split: number; field: number; marker: string; unique: boolean };

type Bucket = { labels: string[]; numbers: number[]; missing: number; other: number };

// Sum small corrections separately so a large and opposite pair does not erase smaller scores.
function sumParts(values: number[]) {
  let sum = 0, correction = 0;
  for (const v of values) {
    const next = sum + v;
    correction += Math.abs(sum) >= Math.abs(v) ? (sum - next) + v : (v - next) + sum;
    sum = next;
  }
  return { sum, correction };
}

function total(values: number[]) {
  const { sum, correction } = sumParts(values);
  return sum + correction;
}

function statistics({ labels, numbers, missing, other }: Bucket, index: number) {
  const n = numbers.length;
  numbers.sort((a, b) => a - b);
  const sum = total(numbers);
  return {
    id: index + 1, labels,
    Rows: n + missing + other, Numeric: n, Missing: missing, Other: other,
    Mean: n ? sum / n : null, Sum: n ? sum : null,
    Median: n ? (numbers[Math.floor((n - 1) / 2)] + numbers[Math.floor(n / 2)]) / 2 : null,
    Minimum: numbers[0] ?? null, Maximum: numbers.at(-1) ?? null,
  };
}

export function groupRows(sheet: Sheet, config: Settings) {
  const { group, split, field, marker, unique } = config;
  const groups = new Map<string, Bucket>();
  sheet.rows.forEach((row, i) => {
    if (unique && sheet.originals[i] !== null) return;
    const labels = split < 0 ? [row[group]] : [row[group], row[split]];
    const key = JSON.stringify(labels);
    let bucket = groups.get(key);
    if (!bucket) {
      bucket = { labels, numbers: [], missing: 0, other: 0 };
      groups.set(key, bucket);
    }
    const kind = cellKind(row[field], marker);
    if (kind === "Number") bucket.numbers.push(Number(row[field]));
    else if (kind === "Blank" || kind === "Null marker") bucket.missing++;
    else bucket.other++;
  });
  return Array.from(groups.values(), statistics);
}

export type Group = ReturnType<typeof statistics>;

export function rankGroups(groups: Group[], by: Measure, minimum: number, ascending: boolean) {
  return groups.filter(g => g.Numeric >= minimum).sort((a, b) => {
    const x = a[by], y = b[by];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return ascending ? x - y : y - x;
  });
}

export function summaryCsv(groups: Group[], headers: string[], config: Settings) {
  const { group, split, field, marker, unique } = config;
  return csv(groups.map(({ labels, ...stats }) => ({
    ...stats, group_field: headers[group], split_field: headers[split] ?? "",
    group_json: JSON.stringify(labels), value_field: headers[field],
    null_marker: marker, duplicates_removed: unique,
  })));
}


// Compare numeric observations across all qualifying groups, independently of table pagination.
export function groupBenchmarks(groups: Group[]) {
  const active = groups.filter(g => g.Numeric).sort((a,b) => b.Mean! - a.Mean!);
  const count = active.reduce((n,g) => n + g.Numeric, 0);
  const { sum, correction } = sumParts(active.map(g => g.Sum!));
  const pooled = count ? (sum + correction) / count : null;
  const typical = count ? total(active.map(g => g.Mean!)) / active.length : null;
  let rank = 1;
  const rows = active.map((g,i) => {
    if (i && g.Mean !== active[i-1].Mean) rank = i + 1;
    const remaining = count - g.Numeric;
    // Subtract the group before adding the correction to retain small peers.
    const peers = remaining ? (sum - g.Sum! + correction) / remaining : null;
    return {
      group_id: g.id, rank, numeric: g.Numeric, weight_pct: 100 * g.Numeric / count,
      coverage_pct: 100 * g.Numeric / g.Rows, mean: g.Mean!, range: g.Maximum! - g.Minimum!,
      median_gap: g.Mean! - g.Median!, pooled_mean: pooled!, equal_mean: typical!,
      peer_mean: peers, peer_gap: peers === null ? null : g.Mean! - peers,
      influence: peers === null ? null : pooled! - peers,
    };
  });
  return { count, pooled, typical, rows };
}
