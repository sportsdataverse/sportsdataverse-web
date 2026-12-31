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
export const palettes = {
  light: { background:"#ffffff", ink:"#0e1626", grid:"#d8e0eb", fills:["#2064b5","#b44218","#087050"] },
  dark: { background:"#0e1626", ink:"#f1f5f9", grid:"#364155", fills:["#70baff","#ff9660","#50dbac"] },
};
export const chartLook = z.object({
  width: z.union([z.literal(1500), z.literal(1920)]),
  theme: z.enum(["light","dark"]),
  font: z.enum(["sans-serif","serif","monospace"]),
  season: z.string().max(64),
  exclusions: z.string().max(100),
});
export type ChartLook = z.infer<typeof chartLook>;
export const markSide = 10;
export const rights = "Source license and attribution requirements apply. Check permissions before sharing.";
export type PlotRow = Chart["points"][number] & { source: number; team: string; rank: string };

export function pointRows(chart: Chart, rows: Row[], sources: number[]): PlotRow[] {
  return chart.points.map((point,i) => {
    const source = sources[i], row = rows[source-1];
    const team = row.team_name ?? row.team ?? row.school;
    const rank = row.rank;
    return { ...point, source, team: typeof team === "string" ? team : "",
      rank: typeof rank === "number" || typeof rank === "string" ? String(rank) : "" };
  });
}

export function seasonCaption(rows: Row[], sources: number[]) {
  const seasons = sources.map(source => read(rows[source-1],"season"));
  const years = [...new Set(seasons.filter(v => Number.isInteger(v) && v >= 1800 && v <= 2500))].sort();
  if (!years.length) return "Season unavailable";
  const values = years.length > 6 ? years[0] + "–" + years.at(-1) + " (" + years.length + " seasons)" : years.join(", ");
  return "Season " + values + (seasons.some(v => !years.includes(v)) ? " · partial" : "");
}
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

// Keep zero visible even when it would overlap an ordinary tick.
function visibleTicks(s: ReturnType<typeof scale>, spacing: number) {
  const zero = s.position(0);
  const extent = s.ticks.map(t => t.at);
  if (extent.length < 2 || zero < Math.min(...extent) || zero > Math.max(...extent)) return s.ticks;
  return [...s.ticks.filter(t => Math.abs(t.at-zero) >= spacing), { at:zero, label:"0" }];
}

export function chartProjection(chart: Chart, look?: ChartLook) {
  const x = scale(chart.points.map(p => p.x),122,854);
  const y = scale(chart.points.map(p => p.y),look ? 308 : 398,104);
  return { x, y, centers: chart.points.map(p => ({ x:x.position(p.x), y:y.position(p.y) })) };
}

export function chartSvg(chart: Chart, style?: Style, look?: ChartLook, selected?: number, compact = false) {
  const { points, mode } = chart;
  const { x, y, centers } = chartProjection(chart,look);
  const { background, ink, grid, fills } = palettes[look?.theme ?? "light"];
  const xLabel = axis(chart.x, chart.xUnit), yLabel = axis(chart.y, chart.yUnit);
  const groups = [...new Set(points.map(p => p.season))].sort();
  const source = chartSource(chart).flatMap(s => s.replace(/\s/g, " ").match(/.{1,90}/gu) ?? []);
  if (style) source.push(style.theme.attribution + " · " + style.brand.name);
  if (look) source.push(look.season, look.exclusions, rights);
  const height = look ? 600 : 490 + source.length * 20;
  const width = look?.width ?? 1800;

  const bottom = look ? 308 : 398;
  function text(s: string, px: number, py: number, anchor = "start", size = 15, width = 834) {
    const fit = s.length * size * (compact ? 0.95 : 0.75) > width ? ` textLength="${width}" lengthAdjust="spacingAndGlyphs"` : "";
    return `<text x="${px}" y="${py}" text-anchor="${anchor}" font-size="${size}"${fit}>${xml(s)}</text>`;
  }
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height * width / 900}" viewBox="0 0 900 ${height}" font-family="${(style?.theme.font ?? look?.font ?? "sans-serif")}" fill="${ink}">`,
    `<title>${xml(yLabel)} by ${xml(xLabel)}</title><rect width="900" height="${height}" fill="${background}"/>`,
    text(yLabel, 30, compact ? 51 : 38, "start", compact ? 38 : 20, style?.theme.showLogo ? 745 : 834),
    ...(style?.theme.showLogo && style.brand.logo ?
      [`<image x="823" y="10" width="40" height="40" href="${style.brand.logo}"/>`] : []),
    text(xLabel, 488, bottom + (compact ? 114 : 63), "middle", compact ? 38 : 16, 790),
    ...(compact ? [] : source).map((line, i) => text(line, 30, bottom + 95 + i * 20, "start", 14)),
  ];
  for (const { at, label } of visibleTicks(y,compact ? 49 : 24)) {
    parts.push(`<path stroke="${(label === "0" ? ink : grid)}" d="M114,${at}H862"/>`, text(label, 100, at + (compact ? 12 : 5), "end", compact ? 36 : 14, 90));
  }
  for (const { at, label } of visibleTicks(x,98)) {
    if (label === "0") parts.push(`<path stroke="${ink}" d="M${at},98V${bottom+6}"/>`);
    parts.push(text(label, at, bottom + (compact ? 55 : 31), "middle", compact ? 36 : 14, 88));
  }
  groups.forEach((season, i) => {
    const color = (style?.brand.colors ?? fills)[i];
    const series = points.filter(p => p.season === season).sort((a,b) => a.x - b.x);
    const locations = series.map(p => x.position(p.x) + "," + y.position(p.y));
    const label = (season ?? "All rows") + " · " + series.length + " plotted";
    function square(loc: string, legend = false) {
      const outline = i === 0 ? "" : `<path fill="none" stroke="${ink}" stroke-width="1.5" stroke-dasharray="${(i === 1 ? "none" : "3 2")}" d="${squarePath(markSide+3)}"/>`;
      return `<g transform="translate(${loc})"><path fill="${color}" stroke="${legend ? "none" : background}" d="${squarePath(markSide)}"/>${outline}</g>`;
    }
    if (compact) {
      const line = 465+i*49;
      parts.push(square("42,"+line,true), text(label, 72, line+12, "start", 36, 790));
    } else {
      parts.push(square((36 + i*270) + ",69",true), text(label, 50 + i*270, 74, "start", 15, 242));
    }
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
    for (const loc of locations) parts.push(square(loc));
  });
  const focus = selected === undefined ? undefined : centers[selected];
  if (focus) parts.push(`<path transform="translate(${focus.x},${focus.y})" fill="none" stroke="${ink}" stroke-width="2" d="${squarePath(markSide+9)}"/>`);
  return parts.join("") + "</svg>";
}
