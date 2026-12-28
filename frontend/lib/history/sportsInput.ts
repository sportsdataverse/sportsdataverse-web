import { z } from "zod";
import { fail } from "./read.ts";

export const key = z.string().trim().min(1).max(48).regex(/^[A-Za-z0-9][A-Za-z0-9 ._-]*$/);
export const wildcard = z.union([key, z.literal("*")]);
export const period = z.int().min(1).max(30);
export const seconds = z.int().min(0).max(900);
export const margin = z.int().min(-200).max(200);
export const yards = z.int().min(0).max(100);
export const integer = z.string().regex(/^-?\d{1,4}$/).transform(Number);
export const dataset = z.string().max(150000).transform(text => {
  try { return JSON.parse(text) as unknown; }
  catch { fail("Use valid JSON for the supplied records."); }
});

export function distinct(ids: string[]) {
  if (new Set(ids).size !== ids.length) fail("Use distinct IDs and sequence numbers.");
}
