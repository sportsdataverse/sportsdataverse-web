import type { Criteria, Result } from "./csvFilter.ts";

export function filterImpact(rows: Result, criteria: Criteria, omit: number, threshold: number, pin: boolean) {
  const remaining = criteria.rules.length - (omit ? 1 : 0);
  const minimum = Math.min(threshold, remaining);
  const bins = Array<number>(remaining + 1).fill(0);
  let added = 0, removed = 0, protectedCount = 0;
  const audit = rows.map(r => {
    const matches = r.matched === "None" ? [] : r.matched.split(" ").map(Number);
    const hits = matches.filter(n => n !== omit).length;
    bins[hits]++;
    const candidate = (hits >= minimum) !== criteria.invert ? "Keep" : "Reject";
    const pinned = pin && r.reason === "Manual";
    if (pinned && candidate !== r.decision) protectedCount++;
    const proposed = pinned ? r.decision : candidate;
    const movement = proposed === r.decision ? "Stable" : proposed === "Keep" ? "Added" : "Removed";
    if (movement === "Added") added++;
    if (movement === "Removed") removed++;
    return { source: r.source, hits, current: r.decision, proposed, movement, pinned,
      omit: omit || "None", minimum, remaining, inverse: criteria.invert };
  });
  return { bins, audit, added, removed, protectedCount, minimum, remaining };
}
