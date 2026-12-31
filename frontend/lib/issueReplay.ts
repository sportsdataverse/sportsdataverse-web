import type { parseCsv } from "./csvProfile.ts";
import type { IssueDraft } from "./issueDraft.ts";

type Sheet = ReturnType<typeof parseCsv>;
type Source = Pick<IssueDraft, "source" | "season" | "filters" | "sha256">;
export type Expectation =
  | { kind: "coverage"; min: string; max: string }
  | { kind: "value"; field: string; row: string; expected: string; tolerance: string; unit: string }
  | { kind: "ordering"; field: string; order: string };

export function selectRows(issue: Source, sheet: Sheet, digest: string) {
  const changed = !!issue.sha256 && issue.sha256 !== digest;
  const unsupported: string[] = [];
  const filters = issue.source === "local" ? [] : ["season=" + issue.season, ...issue.filters];
  const predicates = filters.flatMap(filter => {
    const equals = filter.indexOf("=");
    const name = equals < 0 ? filter : filter.slice(0, equals);
    const index = sheet.headers.indexOf(name);
    if (equals < 1 || index < 0) {
      unsupported.push(name || "(empty)");
      return [];
    }
    return [{ index, value: filter.slice(equals + 1) }];
  });
  const rows = sheet.rows.filter(row => predicates.every(({ index, value }) => row[index] === value));
  return { changed, unsupported, rows, headers: sheet.headers };
}

type Selection = ReturnType<typeof selectRows>;
const count = (input: string) => /^\d+$/.test(input) && Number.isSafeInteger(Number(input)) ? Number(input) : NaN;
// Align decimal places before subtracting. An epsilon based on the values can exceed a small tolerance.
function decimal(input: string) {
  const text = input.trim();
  if (text.length > 80 || !Number.isFinite(Number(text))) return null;
  const match = /^([+-]?)(\d+\.?\d*|\.\d+)(?:e([+-]?\d+))?$/i.exec(text);
  if (!match) return null;
  const power = Number(match[3] ?? 0);
  if (Math.abs(power) > 308) return null;
  const [whole, fraction = ""] = match[2].split(".");
  const digits = BigInt(whole + fraction);
  return { value: match[1] === "-" ? -digits : digits, places: fraction.length - power };
}

export function evaluateReplay(selection: Selection, rule: Expectation) {
  const { rows, headers, changed, unsupported } = selection;
  function finding(detail: string, mismatch?: boolean) {
    const outcome = changed || unsupported.length || mismatch === undefined
      ? "Inconclusive" : mismatch ? "Reproduced" : "No longer observed";
    return { outcome, detail };
  }
  if (rule.kind === "coverage") {
    const min = count(rule.min), max = count(rule.max);
    if (!(min <= max)) return finding("Supply a valid inclusive row interval.");
    return finding("Filtered row count", rows.length < min || rows.length > max);
  }
  const column = headers.indexOf(rule.field);
  if (column < 0) return finding("Select an available field.");
  if (rule.kind === "value") {
    const row = rows[count(rule.row) - 1];
    if (!row) return finding("Choose a row within the filtered data.");
    const expected = decimal(rule.expected), tolerance = decimal(rule.tolerance), actual = decimal(row[column]);
    if (!rule.unit.trim() || !tolerance || tolerance.value < 0n || !expected || !actual) {
      return finding("Use finite decimals up to 80 characters, a nonnegative tolerance and a unit.");
    }
    const places = Math.max(expected.places, tolerance.places, actual.places);
    const scale = (n: NonNullable<ReturnType<typeof decimal>>) => n.value * 10n ** BigInt(places - n.places);
    const gap = scale(actual) - scale(expected);
    return finding("Absolute error against tolerance", (gap < 0n ? -gap : gap) > scale(tolerance));
  }
  if (!rule.order || !rows.length) return finding("Supply one expected value per line and select matching rows.");
  const expected = rule.order.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n");
  const actual = rows.map(row => row[column]);
  if (expected.length !== actual.length) return finding("Different row counts. Order alone cannot explain the difference.");
  if (actual.every((value, i) => value === expected[i])) return finding("Order matches", false);
  expected.sort();
  actual.sort();
  return actual.every((value, i) => value === expected[i])
    ? finding("Same values in a different order", true) : finding("Values changed. Cannot isolate an ordering issue.");
}

// The exported patch has a fixed vocabulary. No file names, draft text or selected cell values.
export const annotations = ["No annotation", "Check source coverage", "Check units", "Verify sort order", "Request a smaller example"];
export function resolution(result: ReturnType<typeof evaluateReplay>, note: string) {
  const annotation = annotations.slice(1).includes(note) ? note : undefined;
  return JSON.stringify({ outcome: result.outcome, finding: result.detail, annotation }, null, 2);
}
