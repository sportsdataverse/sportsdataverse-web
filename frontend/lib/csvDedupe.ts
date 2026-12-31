import { csvLimits, type parseCsv } from "./csvProfile.ts";
import { csvCell } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
export const policies = ["Most complete", "First", "Last"] as const;
export type Settings = {
  key: number; second: number; trim: boolean; marker: string; policy: typeof policies[number];
};
export type Choices = Map<number, number>;
type Member = { row: number; filled: number };
type Group = { id: number; members: Member[]; suggested: number; changed: number[] };

export const example = "id,season,team,points\n001,2025,Bay,\n002,2025,West,82\n001,2025,Bay,94\n003,2025,East,90\n002,2025,West,82\n001,2026,Bay,101\n,2025,Grove,78";

export function dedupe(sheet: Sheet, settings: Settings) {
  const { key, second, marker, trim, policy } = settings;
  if (key === second) return { error: "Choose two different keys or use only the first." };
  const groups = new Map<string, Member[]>();
  const incomplete: number[] = [];
  const missing = (s: string) => !s.trim() || s === marker;
  sheet.rows.forEach((record, i) => {
    const parts = second < 0 ? [record[key]] : [record[key], record[second]];
    const labels = trim ? parts.map(s => s.trim()) : parts;
    if (labels.some(missing)) {
      incomplete.push(i + 1);
      return;
    }
    const identity = JSON.stringify(labels);
    if (!groups.has(identity)) groups.set(identity, []);
    const filled = record.reduce((n, cell) => n + Number(!missing(cell)), 0);
    groups.get(identity)!.push({ row: i + 1, filled });
  });

  const repeats: Group[] = [];
  let removed = 0;
  for (const members of groups.values()) {
    if (members.length === 1) continue;
    removed += members.length - 1;
    const first = sheet.rows[members[0].row - 1];
    const changed = sheet.headers.map((_, i) => i).filter(i => members.some(m => first[i] !== sheet.rows[m.row - 1][i]));
    const best = members.reduce((a, b) => b.filled > a.filled ? b : a);
    const suggested = policy === "Most complete" ? best : policy === "Last" ? members[members.length - 1] : members[0];
    repeats.push({ id: repeats.length + 1, members, suggested: suggested.row, changed });
  }
  return { repeats, removed, incomplete, retained: groups.size + incomplete.length,
    conflicts: repeats.filter(g => g.changed.length > 0).length };
}

export type Report = Extract<ReturnType<typeof dedupe>, { repeats: Group[] }>;
export function winner(group: Group, choices: Choices) {
  const row = choices.get(group.id);
  return row && group.members.some(m => m.row === row) ? row : group.suggested;
}

// Distinguish literal apostrophe-prefixed formulas from protected raw input.
function encode(value: string, max: number) {
  if (value.length >= max && /^'*[\s\p{Cc}]*[=+@-]/u.test(value)) return null;
  return csvCell(/^'+[\s\p{Cc}]*[=+@-]/u.test(value) ? "'" + value : value);
}

export type ExportKind = "Retained" | "Removed" | "Decisions";
export function dedupeExport(sheet: Sheet, report: Report, choices: Choices, kind: ExportKind) {
  const decisions = sheet.rows.map((_, i) => ({ source: i + 1, group: 0, retained: i + 1, reason: "unique" }));
  for (const n of report.incomplete) decisions[n-1].reason = "incomplete key";
  for (const group of report.repeats) {
    const retained = winner(group, choices);
    const reason = choices.get(group.id) === retained ? "manual" : group.changed.length ? "policy" : "identical";
    for (const member of group.members)
      decisions[member.row-1] = { source: member.row, group: group.id, retained, reason };
  }
  if (kind === "Decisions") {
    const records = decisions.map(d => [d.source, d.group || "", d.retained, d.reason].join(","));
    return { csv: ["source_row,duplicate_group,retained_row,reason", ...records].join("\r\n") };
  }
  const headers = sheet.headers.map(h => encode(h, 120));
  if (headers.includes(null)) return { error: "A protected header would exceed 120 characters. Shorten the header." };
  const lines = [headers.join(",")];
  const encoder = new TextEncoder();
  let bytes = encoder.encode(lines[0]).length;
  for (const { source, retained } of decisions) {
    if ((kind === "Retained") !== (source === retained)) continue;
    const values = sheet.rows[source - 1].map(cell => encode(cell, 16384));
    if (values.includes(null)) return { error: "A protected value would exceed 16,384 characters. Shorten the field." };
    const line = values.join(",");
    bytes += encoder.encode(line).length + 2;
    if (bytes > csvLimits.bytes) return { error: "Output exceeds 2 MiB. Use a smaller input." };
    lines.push(line);
  }
  return { csv: lines.join("\r\n") };
}
