import type { parseCsv } from "./csvProfile.ts";
import { csv } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
export const sampleVersions: [string, string] = [
  "id,team,points,arena\n001,North,89,A\n002,South,90,B\n003,West,86,C\n004,East,99,D\n004,East,95,D",
  "code,points,team,final\n002,90,South,Y\n001,91,North,Y\n005,84,Central,Y\n004,99,East,Y\n,76,West,N",
];
export const outcomes = ["Added", "Removed", "Changed", "Unchanged", "Key only", "Ambiguous", "Missing key"] as const;
type Outcome = typeof outcomes[number];
type Difference = {
  key: string; status: Outcome; before: number | null; after: number | null;
  changes: number | null; first?: { field: string; from: string; to: string };
};

function keyIndex(sheet: Sheet, column: number) {
  const byKey = new Map<string, number>();
  sheet.rows.forEach((row, i) => {
    const key = row[column];
    if (key.trim()) byKey.set(key, byKey.has(key) ? 0 : i + 1);
  });
  return byKey;
}

export function reconcile(left: Sheet, right: Sheet, a: number, b: number) {
  const oldFields = left.headers.filter((_, i) => i !== a);
  const newFields = right.headers.filter((_, i) => i !== b);
  const removed = oldFields.filter(name => !newFields.includes(name));
  const added = newFields.filter(name => !oldFields.includes(name));
  const shared = oldFields.filter(name => newFields.includes(name)).map(field => ({
    field, a: left.headers.indexOf(field), b: right.headers.indexOf(field), changes: 0,
  }));
  const oldRows = keyIndex(left, a);
  const newRows = keyIndex(right, b);
  const rows: Difference[] = [];
  const counts = Object.fromEntries(outcomes.map(k => [k, 0])) as Record<Outcome, number>;
  const compare = (key: string, before: number, after: number) => {
    const result: Difference = { key, before, after, status: "Key only", changes: null };
    if (shared.length) {
      result.changes = 0;
      for (const column of shared) {
        const from = left.rows[before - 1][column.a], to = right.rows[after - 1][column.b];
        if (from === to) continue;
        result.first ??= { field: column.field, from, to };
        result.changes++;
        column.changes++;
      }
      result.status = result.changes ? "Changed" : "Unchanged";
    }
    rows.push(result);
  };
  // Zero denotes a repeated key. Keep each affected source row separate,
  // even when the key is unique on the other side. Never expand a cross product.
  left.rows.forEach((row, i) => {
    const key = row[a], before = i + 1, after = newRows.get(key);
    if (oldRows.get(key) && after) return compare(key, before, after);
    const status = !key.trim() ? "Missing key" : oldRows.get(key) === 0 || after === 0 ? "Ambiguous" : "Removed";
    rows.push({ key, status, before, after: null, changes: null });
  });
  right.rows.forEach((row, i) => {
    const key = row[b], before = oldRows.get(key);
    if (newRows.get(key) && before) return;
    const status = !key.trim() ? "Missing key" : newRows.get(key) === 0 || before === 0 ? "Ambiguous" : "Added";
    rows.push({ key, status, before: null, after: i + 1, changes: null });
  });
  for (const row of rows) counts[row.status]++;
  return { added, removed, shared, rows, counts };
}

export function diffCsv(rows: Difference[], reveal: boolean) {
  return csv(rows.map(r => ({
    status: r.status, before_row: r.before, after_row: r.after, changed_cells: r.changes,
    first_changed_field: r.first?.field ?? "",
    ...(reveal && { key: r.key, first_old_value: r.first?.from ?? "", first_new_value: r.first?.to ?? "" }),
  })));
}


export const fieldEdits = ["Filled", "Cleared", "Spacing only", "Case only", "Replaced"] as const;
type FieldEdit = typeof fieldEdits[number];
type FieldChange = {
  before_row: number; after_row: number; category: FieldEdit; from: string; to: string;
};

function classify(from: string, to: string): FieldEdit {
  if (!from.trim() && to.trim()) return "Filled";
  if (from.trim() && !to.trim()) return "Cleared";
  if (from.trim() === to.trim()) return "Spacing only";
  if (from.toLowerCase() === to.toLowerCase()) return "Case only";
  return "Replaced";
}

export function fieldChanges(result: ReturnType<typeof reconcile>, index: number, left: Sheet, right: Sheet) {
  const column = result.shared[index];
  const edits: FieldChange[] = [];
  const counts = Object.fromEntries(fieldEdits.map(key => [key, 0])) as Record<FieldEdit,number>;
  for (const pair of result.rows) {
    if (pair.status !== "Changed" || pair.before === null || pair.after === null) continue;
    const from = left.rows[pair.before - 1][column.a], to = right.rows[pair.after - 1][column.b];
    if (from === to) continue;
    const category = classify(from,to);
    counts[category]++;
    edits.push({before_row:pair.before,after_row:pair.after,category,from,to});
  }
  const pairs = result.counts.Changed + result.counts.Unchanged;
  return { edits, counts, pairs, rate: pairs ? 100 * edits.length / pairs : null };
}

export function fieldChangesCsv(rows: FieldChange[], field: string, reveal: boolean) {
  return csv(rows.map(({ before_row, after_row, category, from, to }) => ({
    field, before_row, after_row, category, ...(reveal && { from, to }),
  })));
}
