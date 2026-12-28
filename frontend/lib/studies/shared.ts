import { z } from "zod";
import { canRank } from "../statTables.ts";

export const id = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[a-zA-Z0-9_ .-]+$/);
export const value = z.number().min(-1e6).max(1e6);
export const count = z.int().min(0).max(10000);
export const time = z.iso.datetime({ precision: 0 });
export const unique = <T>(rows: T[], key: (r: T) => string) => {
  if (new Set(rows.map(key)).size !== rows.length)
    throw Error(
      "Repeated identifier. Check the example for the expected row granularity.",
    );
};
export function groups<T>(rows: T[], key: (row: T) => string) {
  const index = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    if (!index.has(k)) index.set(k, []);
    index.get(k)!.push(row);
  }
  return [...index.entries()];
}
export const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
export const mean = (v: number[]) => sum(v) / v.length;
export const round = (v: number) => Number(v.toFixed(4));
export type Level = "Hobby" | "Developer" | "Scale";
export function unlocked(tier: string, level: Level) {
  if (level === "Hobby") return canRank(tier);
  return (
    ["scale", "team", "commercial"].includes(tier) ||
    (level === "Developer" && tier === "pro")
  );
}
export type StudyOutput = {
  note: string;
  tables: { title: string; rows: Record<string, unknown>[] }[];
  maps?: {
    name: string;
    cells: { x: number; y: number; count: number; intensity: number }[];
  }[];
  marks?: { label: string; x: number; y: number; side?: number }[];
  download?: unknown;
};
export function study<T>(
  title: string,
  level: Level,
  guide: string,
  schema: z.ZodType<T>,
  example: T,
  run: (input: T) => StudyOutput,
) {
  return {
    title,
    level,
    guide,
    example,
    run: (input: unknown) => run(schema.parse(input)),
  };
}
export type Study = ReturnType<typeof study>;
