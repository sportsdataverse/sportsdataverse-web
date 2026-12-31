import counts from "../content/publicCoverage.json" with { type: "json" };
import numbers from "../content/publicNumbers.json" with { type: "json" };
import { availability } from "./availability.ts";
import { coverageLink, coverageSelection, coverageView, changePoints, type Cell, type CoverageParams } from "./coverageView.ts";
import { datasets } from "./publicData.ts";

type NumericCounts = { zeroes: number; excludedZeroes: number; nonfinal: number; invalid: number };
const numeric: Record<string, Record<string, NumericCounts>> = numbers;
const archive = availability(counts);

export function usableRows(populated: number | null, stats?: NumericCounts) {
  if (populated === null || !stats) return null;
  const { zeroes, excludedZeroes, nonfinal, invalid } = stats;
  if ([populated, zeroes, excludedZeroes, nonfinal, invalid].some(n => !Number.isSafeInteger(n) || n < 0)) return null;
  const usable = populated - nonfinal - invalid;
  if (excludedZeroes > nonfinal || excludedZeroes > zeroes || zeroes - excludedZeroes > usable) return null;
  return { usable, zeroes, excludedZeroes, nonfinal, invalid };
}

function measure(slug: string, field: string, cell: Cell) {
  const data = datasets.find(d => d.slug === slug)!;
  const release = data.releases.find(r => r.year === cell.year);
  const type = data.definitions.find(d => d.Field === field)?.Type;
  const isNumeric = type === "Number" || type === "Integer";
  const audit = release && isNumeric ? usableRows(cell.populated, numeric[release.sha256]?.[field]) : null;
  return {
    ...cell, numeric: isNumeric, audit, usable: isNumeric ? audit?.usable ?? null : cell.populated,
    source: release?.url ?? null, sha256: release?.sha256 ?? null,
  };
}

type Measurement = ReturnType<typeof measure>;

// Hold the earlier coverage rate fixed for the volume component. Whatever
// remains is attributable to the rate difference at the selected row count.
export function compareUsage(current: Measurement, prior?: Measurement) {
  if (!prior || !current.total || !prior.total || current.usable === null || prior.usable === null) return null;
  const ratePoints = changePoints({ ...current, populated: current.usable }, { ...prior, populated: prior.usable })!;
  const rowDelta = current.total - prior.total;
  const usableDelta = current.usable - prior.usable;
  const volumeEffect = rowDelta * prior.usable / prior.total;
  const rateEffect = usableDelta - volumeEffect;
  const presencePoints = changePoints(current, prior)!;
  const shifted = Math.sign(ratePoints) !== Math.sign(presencePoints);
  const movement = ratePoints < 0 ? "Decline" : ratePoints > 0 ? "Improvement" :
    rowDelta ? "Volume only" : "Stable";
  return { ratePoints, presencePoints, rowDelta, usableDelta, volumeEffect, rateEffect, shifted, movement };
}

export function coverageTrends(params: CoverageParams) {
  const filters = coverageSelection(archive, params);
  if (!filters) return null;
  const { visible } = coverageView(archive, filters);
  const rows = visible.flatMap(row => {
    const full = archive.find(a => a.slug === row.slug && a.field === row.field)!;
    return row.cells.map(cell => {
      const baseline = row.baseline ?? full.cells.find(c => c.year === cell.year - 1);
      const current = measure(row.slug, row.field, cell);
      const prior = baseline ? measure(row.slug, row.field, baseline) : undefined;
      const change = compareUsage(current, prior);
      return { slug: row.slug, field: row.field, league: row.league, title: row.title, current, prior, change };
    });
  });
  return { filters, rows, matrix: coverageLink(filters) };
}

export type CoverageTrend = NonNullable<ReturnType<typeof coverageTrends>>["rows"][number];
