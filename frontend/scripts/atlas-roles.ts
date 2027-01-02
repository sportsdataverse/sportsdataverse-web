import { webRoles } from "./web-roles.ts";

const actions = new Map([
  ["find", "FIND"], ["insert", "INSERT"], ["update", "UPDATE"], ["remove", "REMOVE"],
  ["listIndexes", "LIST_INDEXES"], ["createIndex", "CREATE_INDEX"],
]);

// Offline Atlas API payloads only. No credentials, project IDs or network calls.
export function atlasRoles(environment: "development" | "preview") {
  if (environment !== "development" && environment !== "preview") throw new Error("Use a trial environment");
  const db = "sdv_web_" + environment;
  return Object.entries(webRoles(db)).map(([kind, grants]) =>
    role("sdv_" + environment + "_" + kind, db, grants));
}

// Older website builds call createIndex at runtime. Allow only those
// collections and fail closed if the index inventory changes.
export function compatibleWebRole(db: string) {
  if (typeof db !== "string" || /^(admin|config|local|system)$/i.test(db)) throw new Error("Application database required");
  const { runtime, maintenance } = webRoles(db);
  const allowed = new Set(["people", "packages", "responses", "sticker_requests",
    "workspace_activation", "workspace_live_slots", "rate_limits"]);
  for (const { resource } of maintenance) {
    if (!allowed.delete(resource.collection)) throw new Error("Review index scope");
  }
  if (allowed.size) throw new Error("Missing index scope");
  return role("sdv_web_compat_v1", db, [
    ...runtime, ...maintenance.map(({ resource }) => ({ resource, actions: ["createIndex"] })),
  ]);
}

function role(roleName: string, db: string, grants: ReturnType<typeof webRoles>["runtime"]) {
  const grouped = new Map<string, { db: string; collection: string }[]>();
  for (const grant of grants) {
    for (const action of grant.actions) {
      const name = actions.get(action);
      if (!name || grant.resource.db !== db || !grant.resource.collection) throw new Error("Invalid web grant");
      const resources = grouped.get(name) ?? [];
      resources.push({ ...grant.resource });
      grouped.set(name, resources);
    }
  }
  return {
    roleName,
    inheritedRoles: [],
    actions: Array.from(grouped, ([action, resources]) => ({ action, resources })),
  };
}
