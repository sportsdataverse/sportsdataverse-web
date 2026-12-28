import { z } from "zod";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import { publicSource, escapeLabel } from "./socialGraphic.ts";

export const publication = z
  .strictObject({
    dataset: z.string().max(64),
    view: z.enum(["chart", "table"]),
    font: z.enum(["sans-serif", "serif", "monospace"]),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    width: z.number().int().min(640).max(3200),
    height: z.number().int().min(480).max(3200),
    dpi: z.union([z.literal(96), z.literal(150), z.literal(300)]),
    format: z.enum(["svg", "png", "pdf"]),
  })
  .refine((p) => p.width / p.height >= 0.75 && p.width / p.height <= 2);
export type Publication = z.infer<typeof publication>;
export function layout(input: Publication) {
  const spec = publication.parse(input);
  const chart = publicSource(spec.dataset);
  const desc =
    chart.alt + " SportsDataverse " + chart.source.file + " CC BY 4.0.";
  const label = (
    text: string,
    x: number,
    y: number,
    size = 24,
    anchor = "start",
  ) =>
    '<text x="' +
    x +
    '" y="' +
    y +
    '" font-size="' +
    size +
    '" text-anchor="' +
    anchor +
    '">' +
    escapeLabel(text) +
    "</text>";
  const body = chart.rows.map(([team, n], i) => {
    const y = 170 + 65 * i;
    const x = spec.view === "chart" ? 215 + (480 * n) / chart.rows[0][1] : 210;
    return (
      '<path stroke="#e1e7ef" d="M45 ' +
      (y + 20) +
      'H855"/>' +
      label(team, 55, y) +
      label(String(n), 840, y, 24, "end") +
      (spec.view === "chart"
        ? '<path stroke="' +
          spec.color +
          '" stroke-width="8" d="M205 ' +
          (y - 8) +
          "H" +
          x +
          '"/>'
        : "") +
      '<path fill="' +
      spec.color +
      '" d="' +
      squarePath(17) +
      '" transform="translate(' +
      x +
      " " +
      (y - 8) +
      ')"/>'
    );
  });
  const svg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      spec.width +
      '" height="' +
      spec.height +
      '" viewBox="0 0 900 560" fill="#142c47" role="img" font-family="' +
      spec.font +
      '">',
    "<title>" +
      escapeLabel(chart.title) +
      "</title><desc>" +
      escapeLabel(desc) +
      "</desc>",
    '<rect x="-500" y="-500" width="1900" height="1560" fill="white"/>',
    label(chart.title, 48, 59, 34),
    label("TEAM", 55, 110, 18),
    label("REBOUNDS", 840, 110, 18, "end"),
    ...body,
    label(
      "SportsDataverse · " + chart.source.file + " · CC BY 4.0",
      48,
      520,
      19,
    ),
    "</svg>",
  ].join("");
  return { svg, desc };
}
