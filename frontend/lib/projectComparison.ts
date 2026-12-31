import { combineProjects, type Entry } from "./projectShelf.ts";
import { byId, type Progress } from "./toolDirectory.ts";
import { csv } from "./workspaceQuery.ts";

export const views = ["All steps", "Shared steps", "Selected only", "Other only", "Progress differs", "Position differs", "Unfinished in both"] as const;
export type View = typeof views[number];

export function reorderLibrary(entries: Entry[], selected: Entry, delta: -1 | 1) {
  const index = entries.indexOf(selected);
  const to = index + delta;
  if (index < 0 || to < 0 || to >= entries.length) return entries;
  const next = entries.slice();
  next[index] = entries[to];
  next[to] = selected;
  return next;
}

function detail(project: Progress, id: string) {
  const index = project.ids.indexOf(id);
  return {
    position: index < 0 ? null : index + 1,
    status: index < 0 ? "Absent" : project.done.includes(id) ? "Complete" : "Open",
  };
}

export function compareProjects(selected: Progress, other: Progress) {
  const combined = combineProjects(selected, other);
  const rows = combined.ids.map(id => {
    const a = detail(selected, id), b = detail(other, id);
    const shared = a.position !== null && b.position !== null;
    return {
      id, title: byId.get(id)!.title, a, b, shared,
      changed: shared && a.status !== b.status,
      moved: shared && a.position !== b.position,
    };
  });
  return { combined, rows };
}

type Step = ReturnType<typeof compareProjects>["rows"][number];

export function compareView(rows: Step[], view: View) {
  return rows.filter(row => {
    switch (view) {
      case "All steps": return true;
      case "Shared steps": return row.shared;
      case "Selected only": return row.b.position === null;
      case "Other only": return row.a.position === null;
      case "Progress differs": return row.changed;
      case "Position differs": return row.moved;
      case "Unfinished in both": return row.shared && row.a.status === "Open" && row.b.status === "Open";
    }
  });
}

// Recorded names can be sensitive. Export only public tools, positions and progress.
export function comparisonCsv(rows: Step[]) {
  return csv(rows.map(row => ({
    tool: row.id, title: row.title,
    selected_position: row.a.position, selected_status: row.a.status,
    other_position: row.b.position, other_status: row.b.status,
  })));
}
