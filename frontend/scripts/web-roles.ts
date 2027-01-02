import { webIndexes } from "../lib/webIndexes.ts";

import { stickerIndex } from "../lib/stickers.ts";

export const siteIndexes = [...Object.values(webIndexes), stickerIndex];

// Offline candidate actions for the website. Never create users or open a connection here.
// Only the index maintainer needs catalog write privileges on pre-created collections.
const crud = ["find", "insert", "update", "remove"];
const upsert = ["find", "insert", "update"];
const readUpdate = ["find", "update"];
const save = ["find", "insert", "remove"];
const operations: Record<string, string[]> = {
  people: crud, responses: save, projects: crud, packages: crud, [stickerIndex.collection]: crud,
  admin_audit: ["insert"], rate_limits: upsert, explore_bookmarks: save, model_runs: save,
  db_status: upsert, workspace_live_slots: upsert, workspace_activation: crud,
  workspace_managed_embeds: readUpdate, workspace_scouting_reports: readUpdate,
  workspace_daily_updates: ["find"],
};

export function webRoles(db: string) {
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(db)) throw new Error("Named database required");
  const indexed = new Set(siteIndexes.map(spec => spec.collection));
  return {
    runtime: Object.entries(operations).map(([collection, actions]) => ({
      resource: { db, collection }, actions: indexed.has(collection) ? [...actions, "listIndexes"] : [...actions],
    })),
    maintenance: Array.from(indexed, collection => ({
      resource: { db, collection }, actions: ["createIndex", "listIndexes"],
    })),
  };
}
