import type { parseCsv } from "./csvProfile.ts";

type Sheet = ReturnType<typeof parseCsv>;
export const schedules = ["Daily", "Weekdays", "Weekly"] as const;
export type Calendar = {
  date: number; group: number; start: string; end: string; schedule: typeof schedules[number];
};
const day = 86400000;
const iso = (stamp: number) => new Date(stamp).toISOString().slice(0, 10);

// Reject rollovers, timestamps and timezone conversions.
function dateOnly(cell: string) {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(cell) || cell.startsWith("0000")) return null;
  const stamp = Date.parse(cell + "T00:00:00Z");
  return Number.isFinite(stamp) && iso(stamp) === cell ? stamp : null;
}

export function bounds(sheet: Sheet, date: number) {
  let min = Infinity, max = -Infinity;
  for (const row of sheet.rows) {
    const stamp = dateOnly(row[date]);
    if (stamp === null) continue;
    min = Math.min(min, stamp);
    max = Math.max(max, stamp);
  }
  return { start: Number.isFinite(min) ? iso(min) : "", end: Number.isFinite(max) ? iso(max) : "" };
}

type Gap = { id: number; first: string; last: string; missing: number };
type Finding = { row: number; reason: string; id: number | null };

function expectedDates(start: number, end: number, schedule: Calendar["schedule"]) {
  const dates = new Map<number, string>();
  const step = schedule === "Weekly" ? 7 : 1;
  for (let t = start; t <= end; t += day * step) {
    const weekday = new Date(t).getUTCDay();
    if (schedule !== "Weekdays" || (weekday > 0 && weekday < 6)) dates.set(t, iso(t));
  }
  return dates;
}

export function auditCalendar(sheet: Sheet, options: Calendar) {
  const { date, group, schedule } = options;
  const start = dateOnly(options.start), end = dateOnly(options.end);
  if (date === group) return { error: "Use different columns for dates and groups." } as const;
  if (start === null || end === null || end < start)
    return { error: "Set valid start and end dates in chronological order." } as const;
  if ((end - start) / day >= 3660) return { error: "Choose at most 3,660 calendar days." } as const;
  const expected = expectedDates(start, end, schedule);
  if (!expected.size) return { error: "Include at least one expected day in the range." } as const;
  const groups = new Map<string, { id: number; seen: Set<number> }>();
  const issues: Finding[] = [];
  for (const [i, cells] of sheet.rows.entries()) {
    const key = group < 0 ? "All rows" : cells[group];
    const row = i + 1;
    if (!key.trim()) {
      issues.push({ row, reason: "Blank group", id: null });
      continue;
    }
    if (!groups.has(key)) {
      if (groups.size >= 200) return { error: "Choose a column with at most 200 groups." } as const;
      groups.set(key, { id: groups.size + 1, seen: new Set() });
    }
    const { id, seen } = groups.get(key)!;
    const t = dateOnly(cells[date]);
    if (t === null) issues.push({ row, id, reason: "Invalid date" });
    else if (t < start || t > end) issues.push({ row, id, reason: "Outside range" });
    else if (!expected.has(t)) issues.push({ row, id, reason: "Off schedule" });
    else if (seen.has(t)) issues.push({ row, id, reason: "Repeated date" });
    else seen.add(t);
  }
  if (!groups.size) return { error: "No nonblank groups found. Try a different column." } as const;
  const gaps: Gap[] = [];
  const summary = Array.from(groups, ([name, { id, seen }]) => {
    let current: Gap | null = null, longest = 0;
    for (const [t, label] of expected) {
      if (seen.has(t)) { current = null; continue; }
      if (!current) {
        current = { id, first: label, last: label, missing: 0 };
        gaps.push(current);
      }
      current.last = label;
      longest = Math.max(longest, ++current.missing);
    }
    return { id, name, covered: seen.size, missing: expected.size - seen.size, longest };
  });
  return { summary, gaps, issues, covered: sheet.rows.length - issues.length, total: expected.size * groups.size };
}

// Only generated numbers, canonical dates and fixed descriptions leave the browser in reports.
export function gapCsv(gaps: Gap[], schedule: Calendar["schedule"]) {
  return ["group_id,first_date,last_date,missing_dates,schedule",
    ...gaps.map(g => [g.id, g.first, g.last, g.missing, schedule].join(","))].join("\r\n");
}

export function issueCsv(issues: Finding[]) {
  return ["data_row,group_id,reason", ...issues.map(i => [i.row, i.id, i.reason].join(","))].join("\r\n");
}
