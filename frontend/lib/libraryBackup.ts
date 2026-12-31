import { combineProjects, maxProjects, readShelf, type Entry } from "./projectShelf.ts";

export const policies = ["Keep local", "Combine steps", "Use backup"] as const;
export type Policy = typeof policies[number];

export function backupText(entries: Entry[]) {
  return JSON.stringify({ format: "sdv-tool-library", version: 1, entries }, null, 2);
}

export function readBackup(raw: string): Entry[] | null {
  if (raw.length > 65536) return null;
  try {
    const data = JSON.parse(raw);
    if (data?.format !== "sdv-tool-library" || data.version !== 1 ||
      !Array.isArray(data.entries) || !data.entries.length || data.entries.length > maxProjects) return null;
    return readShelf(JSON.stringify(data.entries));
  } catch {
    return null;
  }
}

// Preserve local order and names, including on case-insensitive matches.
export function planRestore(local: Entry[], incoming: Entry[], policy: Policy) {
  const result = [...local];
  let added = 0, kept = 0, updated = 0;
  const rows = incoming.map(({ name, project }) => {
    const index = local.findIndex(entry => entry.name.toLowerCase() === name.toLowerCase());
    let action: string;
    if (index < 0) {
      action = "Add";
      result.push({ name, project });
      added++;
    } else if (policy === "Keep local") {
      action = "Skip";
      kept++;
    } else {
      const current = local[index];
      const combine = policy === "Combine steps";
      action = combine ? "Combine" : "Replace";
      result[index] = { name: current.name, project: combine ? combineProjects(current.project, project) : project };
      updated++;
    }
    const final = index < 0 ? project : result[index].project;
    return { name, action, steps: final.ids.length, complete: final.done.length };
  });
  return { result, rows, added, kept, updated, excess: Math.max(0, result.length - maxProjects) };
}
