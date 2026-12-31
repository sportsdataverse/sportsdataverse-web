type Conflict = { changed: number[]; members: { row: number }[]; id: number; keep: number };

export const impactViews = ["All differences", "Recoverable blanks", "Competing values", "Missing codes only"] as const;

export function retentionImpact(data: string[][], width: number, marker: string, groups: Conflict[]) {
  const columns = Array.from({ length: width }, (_, i) => ({
    column: i + 1, differing: 0, recoverable: 0, competing: 0, codesOnly: 0, otherValues: 0,
    firstGap: null as number | null, firstConflict: null as number | null,
  }));
  const filled = (v: string) => v.trim() !== "" && v !== marker;
  let affectedGroups = 0;
  for (const group of groups) {
    let hasGap = false;
    for (const index of group.changed) {
      const column = columns[index];
      column.differing++;
      const values = new Set(group.members.map(m => data[m.row - 1][index]).filter(filled));
      const kept = data[group.keep - 1][index];
      if (values.size > 1) {
        column.competing++;
        column.firstConflict ??= group.id;
      }
      if (!values.size) column.codesOnly++;
      else if (!filled(kept)) {
        hasGap = true;
        column.recoverable++;
        column.firstGap ??= group.id;
      }
      values.delete(kept);
      column.otherValues += values.size;
    }
    if (hasGap) affectedGroups++;
  }
  return { columns: columns.filter(c => c.differing), affectedGroups };
}

export function impactRows(columns: ReturnType<typeof retentionImpact>["columns"], view: typeof impactViews[number]) {
  switch (view) {
    case "Recoverable blanks": return columns.filter(c => c.recoverable);
    case "Competing values": return columns.filter(c => c.competing);
    case "Missing codes only": return columns.filter(c => c.codesOnly);
    case "All differences": return columns;
  }
}
