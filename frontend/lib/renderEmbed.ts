import { squarePath } from "@sportsdataverse/sdvplot/bins";
import sharp from "sharp";
import { publicCharts, type PublicChart } from "./publicCharts.ts";

// Rasterize fixed-size public snapshots. No URL fields, uploaded SVG or
// saved-query data ever enter the renderer. Keep credit in the pixels.
export type EmbedTheme = { brand: string; palette: "blue" | "green" | "orange" };
export async function renderEmbed(chart: PublicChart, theme?: EmbedTheme) {
  const accent = { blue: "#2468ba", green: "#087459", orange: "#b8450c" }[theme?.palette ?? "blue"];
  const brand = theme?.brand.replace(/[^A-Za-z0-9 .-]/g, "").slice(0, 20);
  const values = chart.rows.map(([, value]) => value);
  const min = Math.floor(Math.min(...values) / 100) * 100;
  const max = Math.ceil(Math.max(...values) / 100) * 100;
  const x = (n: number) => 90 + (n - min) / (max - min || 1) * 282;
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="290" font-family="sans-serif" fill="#132036">',
    '<rect width="480" height="290" fill="#fff"/>',
    `<text x="20" y="32" font-size="21" font-weight="bold">${chart.title}</text>`,
    brand ? `<text x="460" y="31" font-size="13" fill="${accent}" text-anchor="end">${brand}</text>` : "",
    `<text x="20" y="57" font-size="15">Top five teams · ${min} to ${max} rebounds</text>`,
    ...chart.rows.map(([team, value], i) =>
      `<g transform="translate(0 ${88 + 34 * i})">
        <text x="20" y="6" font-size="17">${team}</text>
        <line x1="90" x2="372" stroke="#d8e0eb" stroke-width="2" />
        <path d="${squarePath(13)}" transform="translate(${x(value)} 0)" fill="${accent}" />
        <text x="460" y="6" text-anchor="end" font-size="18">${value}</text>
      </g>`),
    '<text x="20" y="270" font-size="16" font-weight="bold">SportsDataverse · ESPN team season stats</text>',
    "</svg>",
  ].join("");
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

export async function publicChartGet(request: Request, id: string) {
  const chart = publicCharts.find(c => c.id === id);
  if (!chart || new URL(request.url).search) return new Response(null, {status: 404});
  return new Response(await renderEmbed(chart), {headers: {
    "Content-Type": "image/png", "Cache-Control": "public, max-age=86400",
    "X-Content-Type-Options": "nosniff", "Cross-Origin-Resource-Policy": "cross-origin",
  }});
}
