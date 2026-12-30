import { parseProject, type Progress } from "./toolDirectory.ts";

export type Entry = { name: string; project: Progress };
export const maxProjects = 12;

export function projectName(input: string) {
  const name = input.trim().replace(/ +/g, " ").normalize("NFC");
  return name && name.length <= 48 && !/[\p{Cc}\p{Cf}]/u.test(name) ? name : null;
}

export function readShelf(raw: string | null): Entry[] | null {
  if (raw === null) return [];
  if (raw.length > 65536) return null;
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list) || list.length > maxProjects) return null;
    const result: Entry[] = [];
    for (const item of list) {
      const name = typeof item?.name === "string" && projectName(item.name);
      if (!name || result.some(e => e.name.toLowerCase() === name.toLowerCase())) return null;
      const project = parseProject(JSON.stringify({ ...item.project, version: 1 }));
      if (!project) return null;
      result.push({ name, project });
    }
    return result;
  } catch {
    return null;
  }
}

export function combineProjects(current: Progress, saved: Progress) {
  const ids = [...new Set([...current.ids, ...saved.ids])];
  return { ids, done: ids.filter(id => current.done.includes(id) || saved.done.includes(id)) };
}
