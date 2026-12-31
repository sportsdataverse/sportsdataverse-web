import { cellKind, type parseCsv } from "./csvProfile.ts";
import { selectedCsv } from "./selectedCsv.ts";
import { csv } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
export const operators = ["Equals", "Contains", "Starts with", "Ends with", "At least", "At most", "Missing", "Present"] as const;
export type Rule = { field: number; op: typeof operators[number]; value: string };
export type Criteria = { rules: Rule[]; mode: "All" | "Any"; fold: boolean; trim: boolean; marker: string; invert: boolean };
export const initial: Criteria = { rules: [{ field: 0, op: "Equals", value: "" }], mode: "All", fold: false, trim: false, marker: "", invert: false };

export function takesValue(op: Rule["op"]) {
  return op !== "Missing" && op !== "Present";
}

function numberOp(op: Rule["op"]) {
  return op === "At least" || op === "At most";
}

export function filterRows(sheet: Sheet, criteria: Criteria) {
  const { rules, mode, marker, trim, fold, invert } = criteria;
  const clean = (s: string) => trim ? s.trim() : s;
  const text = (s: string) => fold ? s.toLowerCase() : s;
  if (!rules.length || rules.length > 4) return { error: "Use one to four conditions." };
  for (const [i, { field, op, value }] of rules.entries()) {
    if (!sheet.headers[field] || !operators.includes(op)) return { error: "Check condition " + (i + 1) + "." };
    if (!takesValue(op)) continue;
    if (!value.trim()) return { error: "Enter a value for condition " + (i + 1) + " or choose Missing." };
    if (numberOp(op) && cellKind(clean(value), "") !== "Number")
      return { error: "Enter a plain number for condition " + (i + 1) + "." };
  }

  const checks = rules.map(({ field, op, value }) => {
    const target = text(clean(value));
    return (row: string[]) => {
      const raw = clean(row[field]);
      const absent = !raw.trim() || raw === marker;
      if (op === "Missing") return absent;
      if (op === "Present") return !absent;
      if (absent) return false;
      if (numberOp(op)) return cellKind(raw, "") === "Number" &&
        (op === "At least" ? Number(raw) >= Number(target) : Number(raw) <= Number(target));
      const actual = text(raw);
      if (op === "Contains") return actual.includes(target);
      if (op === "Starts with") return actual.startsWith(target);
      if (op === "Ends with") return actual.endsWith(target);
      return actual === target;
    };
  });
  const counts = checks.map(() => 0);
  const decisions = sheet.rows.map((row, index) => {
    const matched: number[] = [];
    checks.forEach((check, i) => {
      if (check(row)) { counts[i]++; matched.push(i + 1); }
    });
    const pass = mode === "All" ? matched.length === rules.length : matched.length > 0;
    return { source: index + 1, matched: matched.join(" ") || "None", keep: pass !== invert };
  });
  return { decisions, counts };
}

export type Report = Extract<ReturnType<typeof filterRows>, { counts: number[] }>;
export function reviewRows(report: Report, edits: Set<number>) {
  return report.decisions.map(({ source, matched, keep }) => ({
    source, matched, decision: keep !== edits.has(source) ? "Keep" : "Reject", reason: edits.has(source) ? "Manual" : "Filter",
  }));
}
export type Result = ReturnType<typeof reviewRows>;
export const exportsList = ["Kept", "Rejected", "Decisions"] as const;
export function filterExport(sheet: Sheet, rows: Result, kind: typeof exportsList[number]) {
  if (kind === "Decisions") return { csv: csv(rows) };
  return selectedCsv(sheet, source => rows[source - 1].decision === (kind === "Kept" ? "Keep" : "Reject"));
}
