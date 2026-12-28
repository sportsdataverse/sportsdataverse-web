import type { Row } from "./workspaceQuery.ts";

type Scalar = boolean | number | string;
type Kind = "Absent" | "Null" | "Blank" | "Number" | "Text" | "Boolean" | "Nested" | "Invalid";

function classify(value: unknown): Kind {
  if (value === null) return "Null";
  if (typeof value === "string") return value.trim() ? "Text" : "Blank";
  if (typeof value === "number") return Number.isFinite(value) ? "Number" : "Invalid";
  if (typeof value === "boolean") return "Boolean";
  return typeof value === "object" ? "Nested" : "Invalid";
}

function summarize(numbers: number[]) {
  if (!numbers.length) return null;
  numbers.sort((a, b) => a - b);
  const n = numbers.length;
  const lo = numbers[Math.floor((n - 1) / 2)], hi = numbers[Math.floor(n / 2)];
  const sum = lo + hi;
  const median = Number.isFinite(sum) ? sum / 2 : lo / 2 + hi / 2;
  return { n, min: numbers[0], median, max: numbers[n - 1] };
}

// Inspect one column on demand, using the bounded workspace response in its original order.
// Map keys preserve both scalar type and exact content, including leading zeros and spaces.
export function inspectColumn(rows: Row[], column: string) {
  const counts: Record<Kind, number> = {
    Absent: 0, Null: 0, Blank: 0, Number: 0, Text: 0, Boolean: 0, Nested: 0, Invalid: 0,
  };
  const groups = new Map<Scalar, number[]>();
  const numbers: number[] = [];
  const entries = rows.map((row, i) => {
    const present = Object.hasOwn(row, column);
    const value = present ? row[column] : undefined;
    const kind = present ? classify(value) : "Absent";
    counts[kind]++;
    const source = i + 1;
    const missing = kind === "Absent" || kind === "Blank" || kind === "Null";
    let group: number[] | undefined;
    if ((typeof value === "number" && Number.isFinite(value)) ||
        (typeof value === "string" && !missing) || typeof value === "boolean") {
      group = groups.get(value) ?? [];
      group.push(source);
      groups.set(value, group);
      if (typeof value === "number") numbers.push(value);
    }
    return { source, kind, missing, sample: group ? JSON.stringify(value) : null, group };
  });
  const missing = counts.Absent + counts.Null + counts.Blank;
  const scalarCount = counts.Number + counts.Text + counts.Boolean;
  const repeats = [...groups.values()].filter(ids => ids.length > 1).length;
  const types = (["Number", "Text", "Boolean", "Nested"] as const).filter(kind => counts[kind]);
  const unsafeIds = numbers.some(n => Number.isInteger(n) && !Number.isSafeInteger(n));
  return {
    counts, missing, types, unsafeIds, filled: rows.length - missing - counts.Invalid,
    scalarCount, distinct: groups.size, repeats, numeric: summarize(numbers),
    unique: !unsafeIds && !!rows.length && groups.size === rows.length && types.length === 1,
    entries: entries.map(({ group, ...entry }) => ({
      ...entry, repeated: group && group.length > 1 ? group[0] : null,
    })),
  };
}
