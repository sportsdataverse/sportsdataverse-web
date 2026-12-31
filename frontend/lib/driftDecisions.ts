import { cellKind, type parseCsv } from "./csvProfile.ts";
import type { compareFields } from "./csvDrift.ts";

export type Fields = NonNullable<ReturnType<typeof compareFields>>;
export type Scope = { previous: string; incoming: string; marker: string; fold: boolean; limit: number };
export const categories = ["Expected", "Suspicious", "Unresolved"] as const;
export type Decision = {
  at: string; field: string; category: typeof categories[number]; reason: string;
};

export async function snapshotHash(file: Blob) {
  const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
}

export function fieldName(f: Fields[number]) {
  return f.before?.field ?? f.after!.field;
}

export function protectedReport(fields: Fields) {
  return fields.map(f => ({
    previous: f.before?.field ?? null, incoming: f.after?.field ?? null,
    previousRows: f.before?.rows ?? null, incomingRows: f.after?.rows ?? null,
  }));
}

export function maskedRows(sheet: ReturnType<typeof parseCsv>, position: number, marker: string, selection: string) {
  const rows = selection.split(",").map(s => s.trim());
  if (!selection.trim()) return [];
  if (rows.length > 5 || rows.some(s => !/^[1-9]\d*$/.test(s) || +s > sheet.rows.length)) return null;
  return [...new Set(rows)].map((row, index) => ({
    sample: index + 1, kind: cellKind(sheet.rows[+row - 1][position - 1], marker),
  }));
}

export function validDecision(d: Decision) {
  return categories.includes(d?.category) && typeof d.reason === "string" &&
    d.reason.length <= 300 && (d.category !== "Expected" || !!d.reason.trim());
}

export function readDecisions(raw: string, scope: Scope, fields: Fields): Decision[] | string {
  try {
    const file = JSON.parse(raw);
    if (file?.version !== 1 || !Array.isArray(file.history) || file.history.length > 1000)
      return "Choose a version 1 decision history.";
    if ((Object.keys(scope) as (keyof Scope)[]).some(k => file.scope?.[k] !== scope[k]))
      return "Snapshots or checks changed. This review no longer applies.";
    const names = new Set(fields.map(fieldName));
    let last = "";
    for (const d of file.history) {
      if (!validDecision(d) || !names.has(d.field) || typeof d.at !== "string" ||
        !Number.isFinite(Date.parse(d.at)) || new Date(d.at).toISOString() !== d.at || last > d.at)
        return "Check decision fields, reasons and timestamps.";
      last = d.at;
    }
    return file.history;
  } catch { return "Choose a valid review JSON file."; }
}

export function resolution(fields: Fields, history: Decision[], other: Decision[]) {
  const current = new Map(history.map(d => [d.field, d.category]));
  const comparison = new Map(other.map(d => [d.field, d.category]));
  const conflicts: string[] = [];
  let reviewed = 0;
  for (const f of fields) {
    const name = fieldName(f);
    const mine = current.get(name), theirs = comparison.get(name);
    if (mine && mine !== "Unresolved") {
      reviewed++;
      if (theirs && theirs !== "Unresolved" && theirs !== mine) conflicts.push(name);
    }
  }
  return { current, conflicts, reviewed, open: fields.length - reviewed };
}
