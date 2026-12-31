import { readBackup } from "./libraryBackup.ts";
import { prepareHandoff, readHandoff, type Handoff } from "./projectHandoff.ts";
import { readShelf, maxProjects } from "./projectShelf.ts";
import { parseProject } from "./toolDirectory.ts";

export const libraryKey = "sdv:toolkit-library:v1";
type StorageAccess = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Selection = "Add" | "Copy" | "Replace" | "Skip";
export type Choices = Map<string, Selection>;

export async function previewPackage(raw: string) {
  if (raw.length > 131072) throw new Error("Use a file up to 128 KiB.");
  const input = raw.trim();
  const data = input.startsWith("{") ? JSON.parse(input) : null;
  if (data && ("handoff" in data || "checksum" in data))
    return { transfer: await readHandoff(raw), format: "Version 2 · checksum verified" };

  const backup = readBackup(input);
  const single = backup ? null : parseProject(input);
  const projects = backup ?? (single ? [{ name: "Imported toolkit", project: single }] : null);
  if (!projects) throw new Error("Use a project handoff, library backup or saved toolkit with supported tools.");
  return {
    transfer: prepareHandoff(projects, "", true, false),
    format: backup ? "Version 1 library · keep names and progress" :
      data ? "Version 1 toolkit · add a project name" : "Legacy list · add a name and mark every step open",
  };
}

function copyName(name: string, used: Set<string>) {
  for (let i = 2; ; i++) {
    const end = " (" + i + ")";
    const stem = name.slice(0, 48 - end.length).replace(/[\uD800-\uDBFF]$/, "").trimEnd();
    const value = stem + end;
    if (!used.has(value.toLowerCase())) return value;
  }
}

export function recoveryPlan(snapshot: string | null, transfer: Handoff, choices: Choices) {
  const local = readShelf(snapshot);
  if (!local) throw new Error("Existing library unreadable. No projects changed.");
  const next = [...local];
  const used = new Set([...local, ...transfer.projects].map(s => s.name.toLowerCase()));
  const rows = transfer.projects.map(incoming => {
    const index = local.findIndex(s => s.name.toLowerCase() === incoming.name.toLowerCase());
    const existing = local[index];
    const choice = choices.get(incoming.name);
    const action = choice === "Skip" ? "Skip" : !existing ? "Add" :
      choice === "Replace" ? "Replace" : choice === "Copy" || transfer.suffix ? "Copy" : "Skip";
    const name = action === "Copy" ? copyName(incoming.name, used) : existing?.name ?? incoming.name;
    const entry = { name, project: incoming.project };
    if (action === "Replace") next[index] = entry;
    else if (action !== "Skip") next.push(entry);
    used.add(name.toLowerCase());
    return { existing, incoming, entry, action };
  });
  const selected = rows.filter(s => s.action !== "Skip");
  const after = JSON.stringify(next);
  const issue = next.length > maxProjects ? "Reduce your selection to fit " + maxProjects + " saved projects." :
    !readShelf(after) ? "Reduce your selection to fit the saved library." : "";
  return {
    rows, selected, issue, after, before: snapshot,
    growth: Math.max(0, after.length - (snapshot?.length ?? 0)) * 2,
    slots: transfer.slots.filter(slot => selected.some(s => s.incoming.name === slot.project)),
  };
}

type Plan = ReturnType<typeof recoveryPlan>;
export function writeLibrary(storage: StorageAccess, plan: Plan, undo = false) {
  const current = undo ? plan.after : plan.before;
  const target = undo ? plan.before : plan.after;
  if (plan.issue || !plan.selected.length) throw new Error(plan.issue || "Choose a project.");
  if (storage.getItem(libraryKey) !== current) throw new Error("Library changed since preview. Reopen the file before restoring.");
  // One storage operation for the entire validated library, including replacements.
  if (target === null) storage.removeItem(libraryKey);
  else storage.setItem(libraryKey, target);
}

export function restoreReport(plan: Plan, success: boolean) {
  const names = plan.selected.map(s => s.entry.name);
  return {
    restored: success ? names : [], failed: success ? [] : names,
    skipped: plan.rows.filter(s => s.action === "Skip").map(s => s.incoming.name),
  };
}
