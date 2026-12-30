import type { FieldCoverage } from "./availability.ts";
import { SITE } from "./metadata.ts";

export const statusFilters = ["Complete", "Partial", "Missing", "Unknown", "Gaps"] as const;
export const changes = { down: "Declined", up: "Improved", same: "Unchanged", unknown: "Unavailable" };
export const allCoverage = {
  league: "", dataset: "", season: "", field: "", status: "", compare: "", order: "", minMissing: "", change: "",
};
export type Filters = typeof allCoverage;
export type CoverageParams = Partial<Record<keyof Filters, string | string[]>>;
export type Cell = FieldCoverage["cells"][number];

function matchingRows(rows: FieldCoverage[], { league, dataset, field }: Filters) {
  return rows.filter(row => (!league || row.league === league) &&
    (!dataset || row.slug === dataset) && (!field || row.field === field));
}

// Blank includes unmeasured cells. A minimum of zero requires a verified count.
function validMinimum(value: string) {
  return !value || (/^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value)));
}

// Known seasons without a release are valid cells. Never substitute another dataset or season.
export function coverageSelection(rows: FieldCoverage[], params: CoverageParams): Filters | null {
  const selection = { ...allCoverage };
  for (const key of Object.keys(allCoverage) as (keyof Filters)[]) {
    const value = params[key];
    if (value === undefined) continue;
    if (!value || typeof value !== "string") return null;
    selection[key] = value;
  }
  const { season, compare, status, order, change } = selection;
  const years = rows[0]?.cells.map(c => String(c.year)) ?? [];
  if ((status && !statusFilters.some(s => s === status)) ||
      (order && !["lowest", "missing", "drop"].includes(order)) ||
      (order === "drop" && !compare) ||
      (change && (!compare || !Object.hasOwn(changes, change))) || !validMinimum(selection.minMissing) ||
      (season && !years.includes(season)) ||
      (compare && (!season || season === compare || !years.includes(compare)))) return null;
  return matchingRows(rows, selection).length ? selection : null;
}

// The archive is newest first. Pick a pair only if a field has measurements on both sides.
// An explicit season is never replaced with another one.
export function previousPair(rows: FieldCoverage[], filters: Filters) {
  const scoped = matchingRows(rows, filters);
  const seasons = scoped[0]?.cells ?? [];
  // availability() aligns every row to the same season columns.
  for (const [i, { year }] of seasons.entries()) {
    if (filters.season && filters.season !== String(year)) continue;
    const prior = seasons.find((_, j) => j > i &&
      scoped.some(row => row.cells[i].populated !== null && row.cells[j].populated !== null));
    if (prior) return { season: String(year), compare: String(prior.year) };
  }
  return null;
}

export function chooseSeasons(filters: Filters, season: string, compare = ""): Filters {
  return {
    ...filters, season, compare,
    order: !compare && filters.order === "drop" ? "" : filters.order,
    change: compare ? filters.change : "",
  };
}

export function coverageLink(selection: Filters) {
  const url = new URL("/data/availability", SITE);
  for (const key of Object.keys(allCoverage) as (keyof Filters)[]) {
    if (selection[key]) url.searchParams.set(key, selection[key]);
  }
  return url.href;
}

function lowestVerified(cells: Cell[]) {
  let lowest: Cell | undefined;
  for (const cell of cells) {
    if (cell.populated === null) continue;
    if (!lowest || (changePoints(cell, lowest) ?? 0) < 0) lowest = cell;
  }
  return lowest;
}

// An unmeasured group has no total. Preserve a measured zero.
function addVerified(sum: number | null, value: number | null) {
  return value === null ? sum : (sum ?? 0) + value;
}

export function coverageView(rows: FieldCoverage[], filters: Filters) {
  const scoped = matchingRows(rows, filters);
  const years = (rows[0]?.cells ?? [])
    .filter(c => !filters.season || String(c.year) === filters.season).map(c => c.year);
  const counts = { Complete: 0, Partial: 0, Missing: 0, Unknown: 0 };
  const invalid = !validMinimum(filters.minMissing);
  const minimum = Number(filters.minMissing);
  let total = 0, shown = 0, measured = 0, comparable = 0;
  const visible = scoped.flatMap(row => {
    const baseline = row.cells.find(c => String(c.year) === filters.compare);
    const selected = baseline && row.cells.find(c => String(c.year) === filters.season);
    const delta = baseline && selected ? changePoints(selected, baseline) : null;
    const direction = delta === null ? "unknown" : delta < 0 ? "down" : delta > 0 ? "up" : "same";
    if (delta !== null) comparable++;
    const cells = row.cells.filter(c => {
      if (!years.includes(c.year)) return false;
      total++;
      if (c.missing !== null) measured++;
      if (invalid || (filters.minMissing && (c.missing === null || c.missing < minimum))) return false;
      if (filters.change && filters.change !== direction) return false;
      counts[c.status]++;
      if (filters.status === "Gaps") return c.status === "Partial" || c.status === "Missing";
      return !filters.status || c.status === filters.status;
    });
    if (!cells.length) return [];
    const fieldMissing = cells.reduce<number | null>((sum, c) => addVerified(sum, c.missing), null);
    shown += cells.length;
    return [{ ...row, cells, baseline, fieldMissing, delta }];
  });
  const missing = visible.reduce<number | null>((sum, row) => addVerified(sum, row.fieldMissing), null);
  if (filters.order === "drop") {
    // Percentage-point changes are bounded by ±100. Unavailable pairs follow all measured ones.
    visible.sort((a, b) => (a.delta ?? 101) - (b.delta ?? 101));
  }
  if (filters.order === "missing") {
    // Measured zeroes precede unknowns. Equal totals keep catalog order.
    visible.sort((a, b) => (b.fieldMissing ?? -1) - (a.fieldMissing ?? -1));
  }
  if (filters.order === "lowest") {
    // One minimum per field, computed only from visible seasons. Ties retain archive order.
    const minima = new Map(visible.map(row => [row, lowestVerified(row.cells)]));
    visible.sort((a, b) => {
      const left = minima.get(a), right = minima.get(b);
      if (!left || !right) return Number(!left) - Number(!right);
      return changePoints(left, right) ?? 0;
    });
  }
  return { visible, years, counts, total, measured, shown, missing, invalid, comparable };
}

// Subtract exact cross-products first, so a 1 in 10,000 change does not fall below 0.01 points.
export function changePoints(cell: Cell, baseline: Cell) {
  if (cell.populated === null || baseline.populated === null || !cell.total || !baseline.total) return null;
  const difference = BigInt(cell.populated) * BigInt(baseline.total) - BigInt(baseline.populated) * BigInt(cell.total);
  return 100 * Number(difference) / (cell.total * baseline.total);
}

export function formatChange(delta: number | null) {
  if (delta === null) return "Comparison unavailable";
  if (!delta) return "No change";
  const magnitude = Math.abs(delta);
  const value = magnitude < 0.01 ? "<0.01" : Number(magnitude.toFixed(2));
  return (delta > 0 ? "Up " : "Down ") + value + (value === 1 ? " percentage point" : " percentage points");
}

export type VisibleRow = ReturnType<typeof coverageView>["visible"][number];

export function coverageRecords(visible: VisibleRow[]) {
  return visible.flatMap(row => row.cells.map(cell => ({
    league: row.league, dataset: row.slug, field: row.field, season: cell.year, status: cell.status,
    rows: cell.total, populated: cell.populated, missing: cell.missing,
    reason: cell.status === "Unknown" ? cell.detail : "",
    comparison_season: row.baseline?.year ?? null,
    comparison_rows: row.baseline?.total ?? null,
    comparison_populated: row.baseline?.populated ?? null,
    change_percentage_points: row.delta,
  })));
}
