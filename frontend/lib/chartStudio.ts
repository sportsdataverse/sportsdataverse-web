import type { Style } from "./brandThemes.ts";
import { squarePath, squarebin } from "@sportsdataverse/sdvplot/bins";
import { z } from "zod";
import { ALL_PAIRS_CAP } from "./platform/chartTokens.ts";
import { cellNumber } from "./platform/viz/scatterMath.ts";
import { querySchema, type Row } from "./workspaceQuery.ts";

const coordinate = z.number().finite().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER);
const unit = z.string().trim().max(24);
const column = z.string().min(1).max(64);

export const chartSchema = z.object({
  query: querySchema,
  x: column, y: column, xUnit: unit, yUnit: unit,
  mode: z.enum(["scatter", "trend"]),
  points: z.array(z.object({
    x: coordinate, y: coordinate, season: z.number().int().min(1800).max(2500).nullable(),
  })).min(1).max(250),
}).refine(c => {
  const groups = new Set(c.points.map(p => p.season));
  if (c.mode === "trend" && repeatedX(c.points)) return false;
  return c.x !== c.y && c.points.length <= c.query.limit && groups.size <= ALL_PAIRS_CAP &&
    (!groups.has(null) || groups.size === 1);
});
export type Chart = z.infer<typeof chartSchema>;

const valid = (n: number) => Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER;

// Give the selectors a usable starting pair without trying every column combination.
export function axes(rows: Row[]) {
  const choices = new Set<string>();
  let pair: string[] | undefined;
  for (const row of rows) {
    let first: string | undefined;
    for (const key of Object.keys(row)) {
      if (!key || key.length > 64 || !valid(cellNumber(row[key]))) continue;
      choices.add(key);
      if (!first) first = key;
      else pair ??= [first, key];
    }
  }
  if (!pair) return [...choices];
  for (const key of pair) choices.delete(key);
  return pair.concat([...choices]);
}

const read = (row: Row, key: string) => Object.hasOwn(row, key) ? cellNumber(row[key]) : NaN;

export function inspectPairs(rows: Row[], x: string, y: string, overlay: boolean) {
  const points: Chart["points"] = [];
  const sources: number[] = [];
  const excluded: Record<string, number[]> = { "Both axes": [], "X only": [], "Y only": [], "Season": [] };
  for (const [index, row] of rows.entries()) {
    const a = read(row, x), b = read(row, y);
    const year = read(row, "season");
    // Each excluded row belongs to one group, with coordinates checked first.
    if (!valid(a) || !valid(b)) {
      excluded[valid(a) ? "Y only" : valid(b) ? "X only" : "Both axes"].push(index + 1);
    } else if (overlay && (!Number.isInteger(year) || year < 1800 || year > 2500)) {
      excluded.Season.push(index + 1);
    } else {
      sources.push(index + 1);
      points.push({ x: a, y: b, season: overlay ? year : null });
    }
  }
  return { points, sources, excluded };
}

export function chartCoverage(rows: Row[], x: string, y: string, paid: boolean, overlay: boolean) {
  const split = paid ? inspectPairs(rows, x, y, true) : null;
  const seasons = new Set(split?.points.map(p => p.season)).size;
  const canCompare = seasons >= 2 && seasons <= ALL_PAIRS_CAP;
  const pairs = split && overlay && canCompare ? split : inspectPairs(rows, x, y, false);
  return { ...pairs, canCompare, seasons };
}

export function chartPoints(rows: Row[], x: string, y: string, overlay: boolean) {
  return inspectPairs(rows, x, y, overlay).points;
}

export function trendConflicts(points: Chart["points"], sources?: number[]) {
  const groups = new Map<string, { x: number; season: number | null; rows: number[] }>();
  for (const [index, { x, season }] of points.entries()) {
    const key = season + "/" + x;
    const group = groups.get(key) ?? { x, season, rows: [] };
    group.rows.push(sources?.[index] ?? index + 1);
    groups.set(key, group);
  }
  return [...groups.values()].filter(group => group.rows.length > 1);
}

export function repeatedX(points: Chart["points"]) {
  return trendConflicts(points).length > 0;
}

// Standalone files use the design guide's light card and categorical slots.
const colors = ["#2a78d6", "#eb6834", "#1baf7a"];
const xml = (s: string) => s.replace(/[^\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, " ")
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const axis = (name: string, units: string) => units ? name + " (" + units + ")" : name;

export function chartSource({ query: q }: Chart) {
  const filter = q.column ? q.column + " " + q.operator + " " + q.value.trim() : "No filter";
  const order = q.order ? " · Order " + q.order + (q.descending ? " descending" : " ascending") : "";
  return ["SportsDataverse · " + q.league + "." + q.table + " · Limit " + q.limit, filter + order];
}

export function chartSummary(chart: Chart, total: number, list = false) {
  const { points, mode, x, y, xUnit, yUnit } = chart;
  const counts = new Map<number, number>();
  for (const { season } of points) {
    if (season !== null) counts.set(season, (counts.get(season) ?? 0) + 1);
  }
  const seasons = [...counts].sort(([a], [b]) => a - b)
    .map(([season, size]) => season + " (" + size + ")").join(", ");
  const range = (values: number[]) => Math.min(...values) + " to " + Math.max(...values);
  return [
    (mode === "trend" ? "Trend" : "Scatter") + " · " + points.length + " of " + total + (list ? " matching list rows" : " returned rows"),
    "X · " + axis(x, xUnit) + " · " + range(points.map(p => p.x)),
    "Y · " + axis(y, yUnit) + " · " + range(points.map(p => p.y)),
    seasons ? "Rows by season · " + seasons : "Single series",
    ...chartSource(chart),
  ].join("\n");
}

function scale(values: number[], start: number, end: number) {
  const lo = Math.min(...values), hi = Math.max(...values);
  const span = hi - lo;
  const position = (n: number) => start + (end - start) * (span ? (n - lo) / span : 0.5);
  const ticks = span ? [...new Set(Array.from({ length: 5 }, (_, i) => lo + span * (i / 4)))] : [lo];
  const labels = ticks.map(v => String(+v.toPrecision(5)));
  const distinct = new Set(labels).size === ticks.length;
  return { position, ticks: ticks.map((n, i) => ({
    at: position(n), label: distinct ? labels[i] : String(n),
  })) };
}

export function chartSvg(chart: Chart, style?: Style) {
  const { points, mode } = chart;
  const x = scale(points.map(p => p.x), 122, 854), y = scale(points.map(p => p.y), 398, 104);
  const xLabel = axis(chart.x, chart.xUnit), yLabel = axis(chart.y, chart.yUnit);
  const groups = [...new Set(points.map(p => p.season))].sort();
  const source = chartSource(chart).flatMap(s => s.replace(/\s/g, " ").match(/.{1,90}/gu) ?? []);
  if (style) source.push(style.theme.attribution + " · " + style.brand.name);
  const height = 490 + source.length * 20;
  function text(s: string, px: number, py: number, anchor = "start", size = 15, width = 834) {
    const fit = s.length * size * 0.65 > width ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : "";
    return `<text x="${px}" y="${py}" text-anchor="${anchor}" font-size="${size}"${fit}>${xml(s)}</text>`;
  }
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="${height * 2}" viewBox="0 0 900 ${height}" font-family="${style?.theme.font ?? "sans-serif"}" fill="#0e1626">`,
    `<title>${xml(yLabel)} by ${xml(xLabel)}</title><rect width="900" height="${height}" fill="#ffffff"/>`,
    text(yLabel, 30, 38, "start", 20, style?.theme.showLogo ? 745 : 834),
    ...(style?.theme.showLogo && style.brand.logo ?
      [`<image x="823" y="10" width="40" height="40" href="${style.brand.logo}"/>`] : []),
    text(xLabel, 488, 461, "middle", 16, 790),
    ...source.map((line, i) => text(line, 30, 493 + i * 20, "start", 14)),
  ];
  for (const { at, label } of y.ticks) {
    parts.push(`<path stroke="#d8e0eb" d="M114,${at}H862"/>`, text(label, 100, at + 5, "end", 14, 90));
  }
  for (const { at, label } of x.ticks) parts.push(text(label, at, 429, "middle", 14, 88));
  groups.forEach((season, i) => {
    const color = (style?.brand.colors ?? colors)[i];
    const series = points.filter(p => p.season === season).sort((a,b) => a.x - b.x);
    const locations = series.map(p => x.position(p.x) + "," + y.position(p.y));
    const label = (season ?? "All rows") + " · " + series.length + " plotted";
    parts.push(`<path fill="${color}" transform="translate(${36 + i*235},69)" d="${squarePath(12)}"/>`,
      text(label, 50 + i*235, 74));
    if (style?.shots) {
      const bins = squarebin(series, {side: 16, x: p => x.position(p.x), y: p => y.position(p.y)});
      const most = Math.max(1, ...bins.map(bin => bin.length));
      for (const bin of bins) {
        parts.push(`<path transform="translate(${bin.x},${bin.y})" fill="${color}" opacity="${0.35 + 0.65*bin.length/most}" d="${squarePath(15)}"><title>${bin.length} attempts</title></path>`);
      }
      return;
    }
    if (mode === "trend" && locations.length > 1) {
      parts.push(`<polyline points="${locations.join(" ")}" stroke="${color}" stroke-width="2" fill="none"/>`);
    }
    for (const loc of locations) {
      parts.push(`<path transform="translate(${loc})" fill="${color}" stroke="#ffffff" d="${squarePath(10)}"/>`);
    }
  });
  return parts.join("") + "</svg>";
}
