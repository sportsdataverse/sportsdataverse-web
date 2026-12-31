import { z } from "zod";
import { cellKind, markers, type parseCsv, ProfileIssue } from "./csvProfile.ts";
import { csv } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
export const checks = [
  "Required", "Unique", "Number", "Integer", "Minimum", "Maximum", "Date", "Boolean", "Width", "One of",
] as const;
export const ruleLimit = 10;
const byteLimit = 32 * 1024;

const ruleSchema = z.strictObject({
  field: z.string().min(1).max(120),
  check: z.enum(checks),
  value: z.string().max(240),
});
const schema = z.strictObject({
  version: z.literal(1),
  marker: z.string().refine(s => markers.includes(s)),
  rules: z.array(ruleSchema).min(1).max(ruleLimit),
});

export type Rule = z.infer<typeof ruleSchema>;
export type RuleSet = z.infer<typeof schema>;

export const examples = "id,score,date,home\n001,98,2024-02-29,true\n002,-3,2025-02-29,false\n002,NA,2025-03-01,yes\n,93,2025-03-02,false\n005,88,2025-03-03,true";

function numeric(raw: string) {
  return cellKind(raw, "") === "Number";
}

export function ruleIssue(rules: Rule[], headers: string[]) {
  if (rules.length > ruleLimit) return "Use at most ten rules.";
  const seen = new Set<string>();
  for (const rule of rules) {
    const { field, check, value } = rule;
    if (!headers.includes(field)) return "A rule references a missing column. Check the file headers.";
    const key = JSON.stringify([field, check]);
    if (seen.has(key)) return "This field already has that check. Edit the existing rule.";
    seen.add(key);
    if (check === "Minimum" || check === "Maximum") {
      if (!numeric(value)) return "Use a plain number for the bound.";
      const other = rules.find(r => r.field === field && r.check === (check === "Minimum" ? "Maximum" : "Minimum"));
      if (other && (check === "Minimum" ? Number(value) > Number(other.value) : Number(value) < Number(other.value)))
        return "The minimum cannot exceed the maximum.";
    } else if (check === "Width") {
      if (!/^[1-9]\d*$/.test(value) || Number(value) > 16384) return "Enter a width from 1 to 16,384.";
    } else if (check === "One of") {
      if (value.split("\n").some(s => !s.trim()) || /[\r\0]/.test(value))
        return "Enter one option per line without blank lines.";
    } else if (value !== "") return "This check does not take a setting.";
  }
}

export async function readRules(file: File, headers: string[]) {
  if (!/\.json$/i.test(file.name) || !file.size || file.size > byteLimit)
    throw new ProfileIssue("Choose a nonempty rules JSON file up to 32 KiB.");
  let data: unknown;
  try {
    data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
  } catch {
    throw new ProfileIssue("Choose a UTF-8 file containing valid JSON.");
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ProfileIssue("Use a version 1 rules file containing one to ten supported rules.");
  const issue = ruleIssue(parsed.data.rules, headers);
  if (issue) throw new ProfileIssue(issue);
  return parsed.data;
}

function validDate(raw: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const date = new Date(raw + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === raw;
}

// Validate only selected fields. Missing cells are handled by Required alone.
// Duplicate failures include the first occurrence so no row wins by position.
export function validateRows(sheet: Sheet, { marker, rules }: RuleSet) {
  const failures = sheet.rows.map((): number[] => []);
  const counts = rules.map(({ field, check, value }, i) => {
    const column = sheet.headers.indexOf(field);
    if (column < 0) throw new ProfileIssue("A rule references a missing column.");
    const missing = (raw: string) => !raw.trim() || raw === marker;
    const frequency = new Map<string, number>();
    if (check === "Unique") for (const row of sheet.rows) {
      const raw = row[column];
      if (!missing(raw)) frequency.set(raw, (frequency.get(raw) ?? 0) + 1);
    }
    const allowed = new Set(value.split("\n"));
    function passes(raw: string) {
      if (missing(raw)) return check !== "Required";
      switch (check) {
        case "Required": return true;
        case "Unique": return frequency.get(raw) === 1;
        case "Number": return numeric(raw);
        case "Integer": return numeric(raw) && /^-?\d+$/.test(raw);
        case "Minimum": return numeric(raw) && Number(raw) >= Number(value);
        case "Maximum": return numeric(raw) && Number(raw) <= Number(value);
        case "Date": return validDate(raw);
        case "Boolean": return cellKind(raw, "") === "Boolean";
        case "Width": return Array.from(raw).length === Number(value);
        case "One of": return allowed.has(raw);
      }
    }
    let total = 0;
    sheet.rows.forEach((row, index) => {
      if (!passes(row[column])) {
        failures[index].push(i + 1);
        total++;
      }
    });
    return total;
  });
  const issues = failures.map((ids, i) => ({ row: i + 1, ids })).filter(row => row.ids.length > 0);
  return { counts, issues, passed: sheet.rows.length - issues.length };
}

export function issuesCsv(issues: ReturnType<typeof validateRows>["issues"], sheet: Sheet, rules: Rule[]) {
  const labels = rules.map((r, i) => "R" + (i + 1) + " C" + (sheet.headers.indexOf(r.field) + 1) + " " + r.check);
  return csv(issues.map(issue => ({
    source_row: issue.row, failed_checks: issue.ids.length, failures: issue.ids.map(id => labels[id - 1]).join(" | "),
  })));
}


type Report = ReturnType<typeof validateRows>;
export type QueueChoice = "All" | "Single" | "Multiple" | "Covered" | "Partial" | "Untouched";

export function repairImpact(report: Report, selected: number[]) {
  const covered = new Set(selected);
  const rows = report.issues.map(({row,ids})=>{
    const left = ids.filter(id=>!covered.has(id));
    const group: "Covered" | "Untouched" | "Partial" = !left.length ? "Covered" : left.length === ids.length ? "Untouched" : "Partial";
    return {row,ids,left,group};
  });
  const counts = {All:rows.length,Single:0,Multiple:0,Covered:0,Partial:0,Untouched:0};
  for (const r of rows) {
    counts[r.group]++;
    counts[r.ids.length === 1 ? "Single" : "Multiple"]++;
  }
  return {rows, counts, total:report.counts.reduce((n,value)=>n+value,0)};
}

type PlannedRow = ReturnType<typeof repairImpact>["rows"][number];
export function repairQueue(rows: PlannedRow[], view: QueueChoice, rule: number, busyFirst: boolean) {
  const result = rows.filter(r => (!rule || r.ids.includes(rule)) && (
    view === "All" || view === r.group || (view === "Single" ? r.ids.length === 1 : view === "Multiple" && r.ids.length > 1)
  ));
  if (busyFirst) result.sort((a,b) => b.ids.length - a.ids.length || a.row - b.row);
  return result;
}

export function repairCsv(rows: PlannedRow[]) {
  const rules = (ids: number[]) => ids.map(n => "R"+n).join(" ");
  return csv(rows.map(r => ({
    source_row:r.row, coverage:r.group, failed_rules:rules(r.ids),
    planned_rules:rules(r.ids.filter(id=>!r.left.includes(id))), remaining_rules:rules(r.left),
  })));
}
