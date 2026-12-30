import { squarePath } from "@sportsdataverse/sdvplot/bins";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og.js";
import { createElement as h } from "react";
import { publicCharts, type PublicChart } from "./publicCharts.ts";

// Rasterize fixed-size public snapshots. No URL fields, uploaded SVG or
// saved-query data ever enter the renderer. Keep credit in the pixels.
export type EmbedTheme = { brand: string; palette: "blue" | "green" | "orange" };

// Use the same bundled display font as the site's OG cards. A serverless
// runtime may have no system fonts, even for basic letters and digits.
const font = readFile(join(process.cwd(), "public/fonts/BarlowCondensed/BarlowCondensed-700.woff"));

export async function renderEmbed(chart: PublicChart, theme?: EmbedTheme) {
  const accent = { blue: "#2468ba", green: "#087459", orange: "#b8450c" }[theme?.palette ?? "blue"];
  const brand = theme?.brand.replace(/[^A-Za-z0-9 .-]/g, "").slice(0, 20);
  const values = chart.rows.map(([, value]) => value);
  const min = Math.floor(Math.min(...values) / 100) * 100;
  const max = Math.ceil(Math.max(...values) / 100) * 100;
  // The plot begins at x=80. Leave space for both ends of the square
  // while preserving the published 90–372 px scale for the markers.
  const x = (n: number) => 10 + (n - min) / (max - min || 1) * 282;
  const row = { display: "flex", alignItems: "center", justifyContent: "space-between" };
  const image = new ImageResponse(
    h("div", { style: {
      width: "100%", height: "100%", display: "flex", flexDirection: "column",
      background: "#fff", color: "#132036", padding: "12px 20px",
      fontFamily: "Barlow Condensed", fontWeight: 700, fontSize: 20,
    } },
      h("div", { style: { ...row, fontSize: 24 } }, h("span", null, chart.title),
        brand && h("span", { style: { fontSize: 14, color: accent } }, brand)),
      h("div", { style: { fontSize: 17, marginBottom: 8 } }, `Top five teams · ${min} to ${max} rebounds`),
      ...chart.rows.map(([team, value]) => h("div", { key: team, style: { ...row, height: 34 } },
        h("span", { style: { width: 60 } }, team),
        h("svg", { width: 302, height: 34, viewBox: "0 0 302 34" },
          h("line", { x1: 10, x2: 292, y1: 17, y2: 17, stroke: "#d8e0eb", strokeWidth: 2 }),
          h("path", { d: squarePath(13), transform: `translate(${x(value)} 17)`, fill: accent })),
        h("span", { style: { width: 78, justifyContent: "flex-end" } }, String(value)),
      )),
      h("div", { style: { fontSize: 17, marginTop: 10 } }, "SportsDataverse · ESPN team season stats")),
    { width: 480, height: 290, fonts: [
      { name: "Barlow Condensed", data: await font, weight: 700 },
    ] },
  );
  return new Uint8Array(await image.arrayBuffer());
}

export async function publicChartGet(request: Request, id: string) {
  const chart = publicCharts.find(c => c.id === id);
  if (!chart || new URL(request.url).search) return new Response(null, {status: 404});
  return new Response(await renderEmbed(chart), {headers: {
    "Content-Type": "image/png", "Cache-Control": "public, max-age=86400",
    "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "cross-origin",
  }});
}
