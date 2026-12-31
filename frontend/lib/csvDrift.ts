import { cellKind, type parseCsv } from "./csvProfile.ts";
import { csv } from "./workspaceQuery.ts";

type Sheet = ReturnType<typeof parseCsv>;
export const driftExample: [string, string] = [
  "id,team,score,listed,rank\n001,Bay,88,true,1\n002,Grove,76,false,2\n003,Bay,91,true,3",
  "id,Team,score,listed,region\n001,Bay,84,true,East\n001,NA,pending,false,West\n003,Bay,90,true,East",
];

export function fingerprint(sheet: Sheet, marker: string) {
  return sheet.headers.map((field, index) => {
    const values = new Set<string>();
    const kinds = new Set<string>();
    let missing = 0;
    for (const row of sheet.rows) {
      const value = row[index], kind = cellKind(value, marker);
      if (kind === "Blank" || kind === "Null marker") missing++;
      else {
        kinds.add(kind);
        values.add(value);
      }
    }
    const rows = sheet.rows.length;
    return { field, position: index + 1, rows, missing, distinct: values.size,
      repeats: rows - missing - values.size, types: [...kinds].sort().join(" + ") || "Empty" };
  });
}

type Column = ReturnType<typeof fingerprint>[number];
export const scopes = ["All fields", "Review", "Added", "Removed", "Position", "Case", "Type", "Missing", "Key lost", "Stable"] as const;

function compare(before: Column | undefined, after: Column | undefined, tolerance: number) {
  const changes: string[] = [];
  let delta: number | null = null;
  if (!before) changes.push("Added");
  else if (!after) changes.push("Removed");
  else {
    if (before.field !== after.field) changes.push("Case");
    if (before.position !== after.position) changes.push("Position");
    if (before.types !== after.types) changes.push("Type");
    if (before.distinct === before.rows && after.distinct !== after.rows) changes.push("Key lost");
    // Compare integer cross products so exact percentage-point boundaries do not round up.
    const change = 100 * (after.missing * before.rows - before.missing * after.rows);
    const scale = before.rows * after.rows;
    delta = change / scale;
    if (change > tolerance * scale) changes.push("Missing");
  }
  return { before, after, changes, delta };
}

export function compareFields(left: Column[], right: Column[], fold: boolean, tolerance: number) {
  const key = (c: Column) => fold ? c.field.toLowerCase() : c.field;
  const a = new Map(left.map(c => [key(c), c]));
  const b = new Map(right.map(c => [key(c), c]));
  if (a.size !== left.length || b.size !== right.length) return null;
  return [...new Set([...a.keys(), ...b.keys()])].map(name => compare(a.get(name), b.get(name), tolerance));
}

type Match = ReturnType<typeof compare>;
export function filterFields(report: Match[], scope: string, search: string) {
  const term = search.trim().toLowerCase();
  return report.filter(({ before, after, changes }) =>
    (scope === "All fields" || (scope === "Stable" ? !changes.length : scope === "Review" ? changes.length : changes.includes(scope))) &&
    [before, after].some(c => c?.field.toLowerCase().includes(term)));
}

export function fieldCsv(matches: Match[], names: boolean, marker: string, fold: boolean, tolerance: number) {
  return csv(matches.map(({ before, after, changes, delta }) => ({
    before_position: before?.position ?? null, after_position: after?.position ?? null,
    ...(names && { before_name: before?.field ?? "", after_name: after?.field ?? "" }),
    flags: changes.join(" | ") || "Stable", previous_type: before?.types ?? "", incoming_type: after?.types ?? "",
    previous_rows: before?.rows ?? null, incoming_rows: after?.rows ?? null,
    previous_missing: before?.missing ?? null, incoming_missing: after?.missing ?? null,
    change_in_points: delta === null ? null : +delta.toFixed(4),
    previous_distinct: before?.distinct ?? null, incoming_distinct: after?.distinct ?? null,
    previous_repeats: before?.repeats ?? null, incoming_repeats: after?.repeats ?? null,
    marker, ignore_case: fold, tolerance_points: tolerance,
  })));
}


// Contrast distributions without assuming the two deliveries contain the same rows.
export function valueDrift(left: Sheet, right: Sheet, before: number, after: number, marker: string) {
  const counts = new Map<string, [number,number]>();
  function collect(sheet: Sheet, field: number, side: 0|1) {
    let n = 0;
    for (const record of sheet.rows) {
      const value = record[field], kind = cellKind(value, marker);
      if (kind === "Blank" || kind === "Null marker") continue;
      const pair = counts.get(value) ?? [0,0];
      pair[side]++;
      counts.set(value,pair);
      n++;
    }
    return n;
  }
  const a = collect(left,before,0), b = collect(right,after,1);
  const rows = Array.from(counts, ([value,[old,now]],i) => {
    const change = a && b ? 100 * (now * a - old * b) / (a * b) : null;
    return { id:i+1, value, old, now, change, group: !old ? "New" : !now ? "Gone" : "Shared" };
  });
  const changed = rows.reduce((sum,r)=>sum+Math.abs(r.change ?? 0),0);
  return { a, b, rows, distance: a && b ? changed / 2 : null,
    newRows:rows.reduce((n,r)=>n+(r.old ? 0 : r.now),0),
    lostRows:rows.reduce((n,r)=>n+(r.now ? 0 : r.old),0) };
}

export function driftCountsCsv(rows: ReturnType<typeof valueDrift>["rows"], before: number, after: number) {
  return csv(rows.map(r=>({before_column:before+1, after_column:after+1, value_id:r.id,
    presence:r.group, previous_count:r.old, incoming_count:r.now, share_change_pp:r.change})));
}
