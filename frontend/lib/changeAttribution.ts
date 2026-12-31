import { reconcile } from "./reconcile.ts";

type Sheet = Parameters<typeof reconcile>[0];
type Group = { label: string; pairs: number; revised: number };
export const thresholds = [0, 0.01, 0.1, 1];

// Use tuples so embedded delimiters and leading zeros survive comparison.
function withKey(sheet: Sheet, primary: number, secondary: string) {
  if (!secondary) return sheet;
  const index = sheet.headers.indexOf(secondary);
  if (index < 0 || index === primary) throw new Error("Select a shared secondary field.");
  return { ...sheet, rows: sheet.rows.map(row => {
    const next = row.slice();
    next[primary] = row[primary].trim() && row[index].trim() ? JSON.stringify([row[primary], row[index]]) : "";
    return next;
  }) };
}

function normalized(value: string) {
  const text = value.trim().replace(/\s+/g, " ");
  const match = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(text);
  if (!match) return text;
  const date = [match[1], match[3].padStart(2, "0"), match[4].padStart(2, "0")].join("-");
  const time = Date.parse(date);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(date) ? date : text;
}

// Scale six fractional places before subtraction to include exact decimal boundaries.
function millionths(value: string) {
  const m = /^(-?)(\d{1,9})(?:\.(\d{1,6}))?$/.exec(value.trim());
  if (!m) return null;
  return (m[1] ? -1 : 1) * (Number(m[2]) * 1000000 + Number((m[3] ?? "").padEnd(6, "0")));
}

export function attribute(left: Sheet, right: Sheet, a: number, b: number, second: string, group: string) {
  const { rows, counts, shared } = reconcile(withKey(left, a, second), withKey(right, b, second), a, b);
  const groups = new Map<string, Group>();
  const groupIndex = left.headers.indexOf(group);
  const fields = shared.filter(c => c.field !== second).sort((x, y) => y.changes - x.changes);
  const single = fields.map(c => ({ field: c.field, rows: [] as number[] }));
  const hidden = thresholds.map(() => 0);
  let newlyBlank = 0, populated = 0, formatting = 0;
  for (const pair of rows) {
    if (!pair.before || !pair.after || !fields.length) continue;
    const before = left.rows[pair.before - 1], after = right.rows[pair.after - 1];
    const label = before[groupIndex] ?? "All";
    const bucket = groups.get(label) ?? { label, pairs: 0, revised: 0 };
    bucket.pairs++;
    groups.set(label, bucket);
    if (pair.status !== "Changed") continue;
    bucket.revised++;
    let cosmetic = true;
    fields.forEach((field, i) => {
      const x = before[field.a], y = after[field.b];
      if (x === y) return;
      if (pair.changes === 1) single[i].rows.push(pair.before!);
      if (normalized(x) !== normalized(y)) cosmetic = false;
      if (!x.trim() && y.trim()) populated++;
      if (x.trim() && !y.trim()) newlyBlank++;
      const oldValue = millionths(x), newValue = millionths(y);
      if (oldValue !== null && newValue !== null) thresholds.forEach((value, k) => {
        if (Math.abs(oldValue - newValue) <= value * 1000000) hidden[k]++;
      });
    });
    if (cosmetic) formatting++;
  }
  const ranked = [...groups.values()].sort((x, y) => y.revised / y.pairs - x.revised / x.pairs || y.pairs - x.pairs);
  return { counts, hidden, newlyBlank, populated, formatting, single, fields, groups: ranked };
}
