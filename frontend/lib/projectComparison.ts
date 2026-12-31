import { combineProjects, type Entry } from "./projectShelf.ts";
import { byId, type Progress } from "./toolDirectory.ts";
import { csv } from "./csvRows.ts";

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

export const progressFilters = ["Any progress", "Open in selected", "Open in other", "Done in both", "Ready to mark in selected", "Ready to mark in other"] as const;
export const stepOrders = ["Selected order", "Other order", "Largest move", "Tool title"] as const;

export function displacement(row: Step) {
  return row.a.position && row.b.position ? row.b.position - row.a.position : null;
}

export function refineSteps(rows: Step[], query: string, progress: typeof progressFilters[number], order: typeof stepOrders[number]) {
  const matches = rows.filter(row => {
    if (!(row.title + " " + row.id).toLowerCase().includes(query.trim().toLowerCase())) return false;
    switch (progress) {
      case "Any progress": return true;
      case "Open in selected": return row.a.status === "Open";
      case "Open in other": return row.b.status === "Open";
      case "Done in both": return row.shared && row.a.status === "Complete" && row.b.status === "Complete";
      case "Ready to mark in selected": return row.changed && row.a.status === "Open";
      case "Ready to mark in other": return row.changed && row.b.status === "Open";
    }
  });
  if (order === "Other order") matches.sort((a, b) => (a.b.position ?? Infinity) - (b.b.position ?? Infinity));
  if (order === "Tool title") matches.sort((a, b) => a.title.localeCompare(b.title, "en"));
  if (order === "Largest move") matches.sort((a, b) => Math.abs(displacement(b) ?? 0) - Math.abs(displacement(a) ?? 0));
  return matches;
}
