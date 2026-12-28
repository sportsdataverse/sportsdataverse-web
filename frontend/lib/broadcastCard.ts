import { z } from "zod";
import type { Panel } from "./history/read.ts";

const evidence = z.object({
  team: z.string(),
  opponent: z.string(),
  through: z.iso.date(),
  query: z.string(),
  projection: z.never().optional(),
  records: z
    .array(
      z.object({
        status: z.literal("Final"),
        date: z.iso.date(),
        available: z.iso.date(),
        source: z.string().min(1).max(48),
      }),
    )
    .min(1)
    .max(300),
});
export function historicalCards(
  panel: Panel,
  today = new Date().toISOString().slice(0, 10),
) {
  return panel.rows.flatMap((r) => {
    const source = panel.gameRecords?.find((g) => g.id === r.Evidence);
    if (
      !source ||
      typeof r.Topic !== "string" ||
      typeof r.Finding !== "string" ||
      r.Finding === "Unavailable" ||
      r.Topic === "Model projection"
    )
      return [];
    let raw: unknown;
    try {
      raw = JSON.parse(source.source);
    } catch {
      return [];
    }
    const result = evidence.safeParse(raw);
    if (!result.success) return [];
    const e = result.data;
    const credits = [...new Set(e.records.map((g) => g.source))];
    if (
      e.through >= today ||
      credits.length > 2 ||
      e.records.some((g) => g.date > e.through || g.available > e.through)
    )
      return [];
    return [
      {
        id: source.id,
        label: r.Topic,
        value: r.Finding,
        match: e.team + " vs " + e.opponent,
        query: e.query,
        attribution:
          "Source · " +
          credits.join(" / ") +
          " · Through " +
          e.through +
          " · " +
          source.id,
      },
    ];
  });
}

export type Card = ReturnType<typeof historicalCards>[number];
export function drawCard(canvas: HTMLCanvasElement, c: Card, color: string) {
  canvas.width = 1920;
  canvas.height = 1080;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas unavailable");
  // Use a transparent frame and a 10% title-safe inset on every side.
  ctx.fillStyle = "#0b1729";
  ctx.fillRect(192, 380, 1536, 592);
  ctx.fillStyle = color;
  ctx.fillRect(192, 380, 24, 592);
  const line = (value: string, y: number, size: number, weight = 700) => {
    ctx.font = weight + " " + size + "px Arial, sans-serif";
    const actual = Math.min(
      size,
      Math.floor((1400 * size) / Math.max(ctx.measureText(value).width, 1)),
    );
    ctx.font = weight + " " + actual + "px Arial, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(value, 264, y, 1400);
  };
  line(c.match, 464, 44, 500);
  line(c.label, 566, 80);
  line(c.value, 755, 158);
  line(c.query, 842, 42, 500);
  line(c.attribution, 923, 38, 500);
}
