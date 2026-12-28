import { squarePath } from "@sportsdataverse/sdvplot/bins";
import { z } from "zod";
import { publicCharts } from "./publicCharts.ts";

export const headline = z
  .string()
  .trim()
  .min(1)
  .max(96)
  .regex(/^[^<>\p{Cc}\p{Cf}]+$/u);
export const social = z.strictObject({
  dataset: z.string().max(64),
  headline,
  shape: z.enum(["square", "portrait"]),
  accent: z.string().regex(/^#[a-fA-F0-9]{6}$/),
});
export type Social = z.infer<typeof social>;
export function publicSource(id: string) {
  const source = publicCharts.find((c) => c.id === id);
  if (!source) throw Error("No approved snapshot");
  return source;
}
export function escapeLabel(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
export function graphic(input: Social) {
  const cfg = social.parse(input);
  const source = publicSource(cfg.dataset);
  const h = cfg.shape === "square" ? 1080 : 1350;
  const heading = Array.from(cfg.headline);
  const parts = [0, 32, 64]
    .map((n) => heading.slice(n, n + 32).join(""))
    .filter(Boolean);
  function text(
    s: string,
    x: number,
    y: number,
    size: number,
    fill = "#eff6ff",
    end = false,
  ) {
    const fit =
      size === 51 && s.length * size > 920
        ? ' textLength="916" lengthAdjust="spacingAndGlyphs"'
        : "";
    // Raster backends may ignore SVG textLength. Fit the raw glyphs too.
    if (fit) size = Math.floor(820 / Array.from(s).length);
    return (
      '<text x="' +
      x +
      '" y="' +
      y +
      '" font-size="' +
      size +
      '" text-anchor="' +
      (end ? "end" : "start") +
      '" fill="' +
      fill +
      '"' +
      fit +
      ">" +
      escapeLabel(s) +
      "</text>"
    );
  }
  const lines = source.rows.map(([team, value], i) => {
    const y = 460 + (i * (h - 630)) / 4;
    const width = Math.round((value / source.rows[0][1]) * 510);
    return (
      text(team, 80, y, 38) +
      text(String(value), 995, y, 40, "#fff", true) +
      '<path d="M260 ' +
      (y - 14) +
      "h" +
      width +
      '" stroke="' +
      cfg.accent +
      '" stroke-width="16"/>' +
      '<path fill="#fff" transform="translate(' +
      (260 + width) +
      " " +
      (y - 14) +
      ')" d="' +
      squarePath(20) +
      '"/>'
    );
  });
  const desc =
    cfg.headline +
    ". " +
    source.alt +
    " Source SportsDataverse, " +
    source.source.file +
    ".";
  return {
    height: h,
    desc,
    svg: [
      '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="' +
        h +
        '" viewBox="0 0 1080 ' +
        h +
        '" font-family="sans-serif" font-weight="bold">',
      "<title>" +
        escapeLabel(desc) +
        '</title><rect width="1080" height="' +
        h +
        '" fill="#091d36"/>',
      '<path d="' +
        squarePath(34) +
        '" fill="' +
        cfg.accent +
        '" transform="translate(98 79)"/>',
      text("SPORTSDATAVERSE", 138, 91, 32),
      ...parts.map((s, i) => text(s, 80, 190 + i * 62, 51)),
      text(source.title + " · Top five", 80, 380, 33, "#b8daed"),
      ...lines,
      text(
        "Source · SportsDataverse · " + source.source.file + " · CC BY 4.0",
        80,
        h - 61,
        22,
        "#c4d9e9",
      ),
      "</svg>",
    ].join(""),
  };
}
