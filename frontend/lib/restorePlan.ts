import { type PlanFile, releaseId } from "./releasePlan.ts";

export const manifestLimit = 64 * 1024;

function invalid(): never {
  throw new Error("Invalid release manifest");
}

// A manifest is a selection request, never a source of download URLs or HTML.
// Return only IDs from this site's archive. Require a complete match to restore.
export function inspectPlan(text: string, releases: PlanFile[]) {
  if (text.length > manifestLimit) invalid();
  let parsed;
  try { parsed = JSON.parse(text); } catch { invalid(); }
  if (parsed?.version !== 1 || !Array.isArray(parsed.files) || !parsed.files.length) invalid();

  const ids = new Set<string>();
  let total = 0;
  const changed: string[] = [];
  let unavailable = 0;
  for (const file of parsed.files) {
    if (typeof file?.dataset !== "string" || !file.dataset || !Number.isSafeInteger(file.season)
      || !Number.isSafeInteger(file.rows) || file.rows < 0 || typeof file.file !== "string"
      || typeof file.sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(file.sha256)) invalid();
    const id = file.dataset + "." + file.season;
    if (ids.has(id)) invalid();
    ids.add(id);
    total += file.rows;
    const current = releases.find(r => r.slug === file.dataset && r.year === file.season);
    if (!current) unavailable++;
    else if (current.sha256 !== file.sha256.toLowerCase() || current.rows !== file.rows || current.file !== file.file)
      changed.push(current.name + " " + current.year);
  }
  if (!Number.isSafeInteger(total) || total !== parsed.totalRows) invalid();
  if (unavailable || changed.length) return { ok: false as const, unavailable, changed };
  return { ok: true as const, ids: releases.map(releaseId).filter(id => ids.has(id)), total };
}

export function comparePlan(current: string[], incoming: string[]) {
  const additions = incoming.filter(id => !current.includes(id));
  const removed = current.filter(id => !incoming.includes(id));
  return { additions, removed, combined: [...current, ...additions] };
}
