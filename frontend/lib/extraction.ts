import type { DisplayPlan } from "./planCatalog.ts";

export type ExtractionPlan = Pick<DisplayPlan, "label" | "bulkExport" | "maxRows">;
export const columns = { game: 12, team: 18, score: 6, notes: 72 };
export const settings = {
  low: ["Minimum rows", 500, 1, 100000],
  high: ["Maximum rows", 20000, 1, 100000],
  archive: ["Full release rows", 25000, 1, 100000000],
  compression: ["Compressed size (%)", 40, 1, 100],
  bandwidth: ["Transfer rate (MB/s)", 5, 1, 10000],
  latency: ["Measured round trip (ms)", 80, 0, 60000],
  overhead: ["Metadata per extra page (bytes)", 200, 0, 1000000],
} as const;
export type Estimates = Record<keyof typeof settings, number>;
const fields = Object.keys(settings) as (keyof Estimates)[];
export const assumptions = Object.fromEntries(fields.map(k => [k, settings[k][1]])) as Estimates;

export function compareExtraction(plan: ExtractionPlan, e: Estimates, selected: (keyof typeof columns)[]) {
  const missing = fields.filter(k => {
    const [, , min, max] = settings[k];
    return !Number.isInteger(e[k]) || e[k] < min || e[k] > max;
  }).map(k => settings[k][0] + " (" + settings[k][2] + "–" + settings[k][3] + ")");
  if (!selected.length) missing.push("At least one projected column");
  if (missing.length) throw new Error("Check these assumptions · " + missing.join(", "));
  if (e.low > e.high || e.high > e.archive) throw new Error("Use minimum ≤ maximum ≤ full release rows.");

  const width = selected.reduce((sum, k) => sum + columns[k], 0);
  const archiveBytes = Object.values(columns).reduce((a, b) => a + b) * e.archive;
  const modes = [
    { label: "Filtered API", size: Math.min(plan.maxRows ?? Infinity, 1000), setup: 0 },
    ...(plan.bulkExport ? [{ label: "Paged export", size: Math.min(plan.maxRows ?? Infinity, 10000), setup: 1 }] : []),
    { label: "Open archive", size: Infinity, setup: 0 },
  ];
  function cost(mode: typeof modes[number], rows: number) {
    const archive = mode.size === Infinity;
    const pages = archive ? 1 : Math.ceil(rows / mode.size);
    const metadata = (pages - 1) * e.overhead;
    const raw = (archive ? archiveBytes : width * rows) + metadata;
    const wire = Math.ceil(raw * e.compression / 100);
    const roundTrip = (pages + mode.setup) * e.latency;
    const transfer = wire / (e.bandwidth * 1000);
    return { label: mode.label, pages, metadata, raw, wire, roundTrip, transfer,
      buffered: raw, streamed: Math.min(65536, raw), total: roundTrip + transfer };
  }
  function fastest(rows: number) {
    return modes.map(m => cost(m, rows)).reduce((a, b) => a.total <= b.total ? a : b);
  }
  const initial = fastest(e.low);
  // A page boundary can reverse the winner again. Search the bounded
  // range in order instead of assuming a single monotonic crossover.
  let change = null;
  for (let row = e.low + 1; row <= e.high; row++) {
    const best = fastest(row);
    if (best.label !== initial.label) {
      change = { row, label: best.label };
      break;
    }
  }
  return { unused: e.archive - e.high, width, initial, change, final: fastest(e.high), estimates: modes.map(m => cost(m, e.high)) };
}
