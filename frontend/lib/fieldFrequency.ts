type Cell = { type: string; raw: string; source: number };
type Group = { first: number; last: number; occurrences: number; type: string; raw: string };
export const frequencies = ["All values", "Singletons", "Repeated", "Most common"] as const;
export const valueOrders = ["Highest count", "Lowest count", "First appearance"] as const;

export function countValues(records: Cell[]) {
  const groups = new Map<string, Group>();
  let filled = 0, peak = 0;
  for (const { raw, type, source } of records) {
    if (type === "Blank" || type === "Null marker") continue;
    const group = groups.get(raw) ?? { first: source, last: source, occurrences: 0, type, raw };
    group.last = source;
    peak = Math.max(peak, ++group.occurrences);
    groups.set(raw, group);
    filled++;
  }
  return { groups: [...groups.values()], filled, peak };
}

export function valueReport({ groups, filled, peak }: ReturnType<typeof countValues>,
  frequency: typeof frequencies[number], order: typeof valueOrders[number], kind: string) {
  const chosen = groups.filter(({ type, occurrences }) => {
    if (kind !== "All types" && type !== kind) return false;
    switch (frequency) {
      case "Singletons": return occurrences === 1;
      case "Repeated": return occurrences > 1;
      case "Most common": return occurrences === peak;
      case "All values": return true;
    }
  });
  if (order !== "First appearance") {
    chosen.sort((a, b) => order === "Highest count" ? b.occurrences - a.occurrences : a.occurrences - b.occurrences);
  }
  let covered = 0;
  const rows = chosen.map(({ first, last, occurrences, type }) => {
    covered += occurrences;
    return { first, last, type, occurrences, share: (100 * occurrences / filled).toFixed(2) + "%",
      cumulative: (100 * covered / filled).toFixed(2) + "%" };
  });
  return { rows, covered };
}
