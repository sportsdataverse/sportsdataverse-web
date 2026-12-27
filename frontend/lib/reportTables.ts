import { defineTable } from "@sportsdataverse/sdvtables";
import { chartVar } from "./platform/chartTokens.ts";

export const endpointSpec = defineTable<{route_pattern: string; n: number}>()
  .columns(c => [c.text("route_pattern", { label: "Route" }), c.int("n", { label: "Requests" })]).build();

export const latencySpec = defineTable<{route_pattern: string; p50: number; p95: number; p99: number}>()
  .columns(c => [
    c.text("route_pattern", { label: "Route" }),
    ...(["p50", "p95", "p99"] as const).map(label =>
      c.num(label, { label, digits: 0, suffix: " ms" })),
  ]).build();

export const pageviewSpec = defineTable<{path: string; n: number; uniques: number}>()
  .columns(c => [c.text("path", { label: "Path" }), c.int("n", { label: "Views" }), c.int("uniques", { label: "Uniques" })]).build();

export const referrerSpec = defineTable<{referrer: string; n: number}>()
  .columns(c => [c.text("referrer", { label: "Referrer" }), c.int("n", { label: "Requests" })]).build();

export const actionSpec = defineTable<{name: string; n: number}>()
  .columns(c => [c.text("name", { label: "Action" }), c.int("n", { label: "Count" })]).build();

export const trafficSpec = defineTable<{ name: string; total: number; series: number[] }>()
  .columns(c => [
    c.text("name", { label: "Traffic" }),
    c.int("total", { label: "24h total" }),
    c.sparkline("series", {
      label: "24h trend", lineColor: chartVar("cat-1"), chartWidth: 180, minValue: 0,
    }),
  ]).build();

type Metric = { name: string; latest: string; series: (number | null)[] };
export const metricSpec = defineTable<Metric>().columns(c => [
  c.text("name", { label: "Metric" }),
  c.text("latest", { label: "Latest reported", align: "right" }),
  c.sparkline("series", {
    label: "Trend →", lineColor: chartVar("cat-1"), chartWidth: 160,
    showArea: true, areaOpacity: 0.1,
  }),
]).build();

export function metricRows(chronological: readonly { metrics?: Record<string, unknown> | null }[]): Metric[] {
  const keys = new Set(chronological.flatMap(r => Object.keys(r.metrics ?? {})));
  return Array.from(keys, name => {
    const series = chronological.map(r => {
      const n = r.metrics?.[name];
      return typeof n === "number" && Number.isFinite(n) ? n : null;
    });
    const latest = series.findLast(n => n !== null);
    return { name, latest: latest?.toPrecision(4) ?? "–", series };
  });
}
