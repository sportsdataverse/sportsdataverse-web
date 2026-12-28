import type { Saved } from "./projects.ts";
import type { comparisons } from "./revisionView.ts";
import type { Row } from "./workspaceQuery.ts";
export type Revision = ReturnType<typeof comparisons>[number];

export function impacts(items: Saved[], changes: Revision[]) {
  const seen = new Set<string>();
  return items.flatMap((item) => {
    const q = item.query;
    if (
      seen.has(item.id) ||
      q.league !== "nba" ||
      q.table !== "player_box" ||
      q.operator !== "eq"
    )
      return [];
    seen.add(item.id);
    const relevant = changes.filter(
      (v) =>
        v.nba &&
        v.source === "Approved box score" &&
        ((q.column === "game_id" && q.value.trim() === v.nba.game) ||
          (q.column === "athlete_id" && q.value.trim() === v.nba.player)) &&
        v.rows.some((r) => r.status === "Corrected"),
    );
    return relevant.length ? [{ item, relevant }] : [];
  });
}
export function observed(v: Revision, field: string, rows: Row[]) {
  const results = rows.filter(
    (r) =>
      v.nba &&
      String(r.game_id) === v.nba.game &&
      String(r.athlete_id) === v.nba.player,
  );
  const value = results[0]?.[field];
  return results.length === 1 &&
    typeof value === "number" &&
    Number.isFinite(value)
    ? String(value)
    : "No unique matching value on this page";
}
