import type { parseCsv } from "./csvProfile.ts";
import { csv } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
type Key = [number] | [number, number];
export const sampleJoin: [string, string] = [
  "team,season,points\nA,2024,88\nA,2025,95\nB,2025,93\nB,2025,80\nC,2025,77\n,2025,90\nNA,2025,89",
  "code,year,coach\nA,2024,Kai\nA,2025,Ari\nB,2025,Sam\nD,2025,Jo\n,2025,Rae\nNA,2025,Kim",
];
export const operations = ["Inner", "Left", "Right", "Full"] as const;
export type Operation = typeof operations[number];
export const contracts = ["Many to one", "One to one", "One to many", "Allow repeats"] as const;
export type Contract = typeof contracts[number];
type Group = { values: string[]; left: number; right: number; leftRow: number | null; rightRow: number | null };

export function joinValues(row: string[], columns: number[], marker: string) {
  const values = columns.map(k => row[k]);
  return values.some(x => !x.trim() || x === marker) ? null : values;
}

function index(sheet: Sheet, columns: Key, marker: string, side: "left" | "right", groups: Map<string, Group>) {
  const missing: number[] = [];
  sheet.rows.forEach((row, i) => {
    const values = joinValues(row, columns, marker);
    if (!values) {
      missing.push(i + 1);
      return;
    }
    const key = JSON.stringify(values);
    const group = groups.get(key) ?? { values, left: 0, right: 0, leftRow: null, rightRow: null };
    group[side]++;
    if (side === "left") group.leftRow ??= i + 1;
    else group.rightRow ??= i + 1;
    groups.set(key, group);
  });
  return { rows: sheet.rows.length, fields: columns.map(i => sheet.headers[i]), missing,
    matched: 0, repeatedKeys: 0, unmatched: 0 };
}

export const categories = ["Many to many", "One to many", "Many to one", "One to one", "Left only", "Right only"] as const;
function category({ left, right }: Group) {
  if (!left) return "Right only";
  if (!right) return "Left only";
  if (left > 1) return right > 1 ? "Many to many" : "Many to one";
  return right > 1 ? "One to many" : "One to one";
}

// Count pairs by frequency. Two 20,000-row files can imply 400 million pairs.
export function planJoin(a: Sheet, b: Sheet, first: Key, second: Key, marker: string) {
  if (first.length !== second.length || [first, second].some(key => new Set(key).size !== key.length))
    throw new Error("Use distinct columns and the same number of keys on both sides.");
  const indexByKey = new Map<string, Group>();
  const left = index(a, first, marker, "left", indexByKey);
  const right = index(b, second, marker, "right", indexByKey);
  const counts = Object.fromEntries(categories.map(c => [c, 0])) as Record<typeof categories[number], number>;
  let pairs = 0;
  const groups = Array.from(indexByKey.values(), group => {
    const matches = group.left * group.right;
    if (matches) {
      pairs += matches;
      left.matched += group.left;
      right.matched += group.right;
    }
    if (group.left > 1) left.repeatedKeys++;
    if (group.right > 1) right.repeatedKeys++;
    const relation = category(group);
    counts[relation]++;
    return { ...group, matches, relation };
  }).sort((x, y) => y.matches - x.matches || (y.left + y.right) - (x.left + x.right));

  left.unmatched = left.rows - left.matched;
  right.unmatched = right.rows - right.matched;
  const output = { Inner: pairs, Left: pairs + left.unmatched, Right: pairs + right.unmatched,
    Full: pairs + left.unmatched + right.unmatched };
  return { left, right, groups, marker, output, counts };
}

export type Plan = ReturnType<typeof planJoin>;
export function checkJoin(plan: Plan, operation: Operation, contract: Contract, limit: string) {
  const { left, right, output } = plan;
  const warnings: string[] = [];
  if (!output.Inner) warnings.push("No keys matched. Check the selected columns and exact text.");
  if (left.repeatedKeys && (contract === "One to one" || contract === "One to many"))
    warnings.push("The left keys must be unique. Add another field or resolve repeats.");
  if (right.repeatedKeys && (contract === "One to one" || contract === "Many to one"))
    warnings.push("The right keys must be unique. Add another field or resolve repeats.");
  const cap = /^[0-9]+$/.test(limit) && Number.isSafeInteger(Number(limit)) && Number(limit) > 0 ? Number(limit) : null;
  if (cap === null) warnings.push("Enter a positive whole number within safe integer range.");
  else if (output[operation] > cap) warnings.push("The selected join exceeds your row budget.");
  return { operation, contract, cap, warnings, rows: output[operation] };
}

export function joinAudit(groups: Plan["groups"]) {
  return csv(groups.map(g => ({
    relationship: g.relation, left_rows: g.left, right_rows: g.right, matched_pairs: g.matches,
    first_left_row: g.leftRow, first_right_row: g.rightRow,
  })));
}

export function joinReport(plan: Plan, check: ReturnType<typeof checkJoin>) {
  const summary = ({ missing, ...rest }: Plan["left"]) => ({ ...rest, missing: missing.length });
  return JSON.stringify({
    comparison: "Exact text. Blank and marked keys never match.", nullMarker: plan.marker || null,
    left: summary(plan.left), right: summary(plan.right), relationships: plan.counts,
    outputRows: plan.output, selected: check,
  }, null, 2);
}
