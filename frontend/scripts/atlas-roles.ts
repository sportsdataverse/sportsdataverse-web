import { webRoles } from "./web-roles.ts";

const actions = new Map([
  ["find", "FIND"], ["insert", "INSERT"], ["update", "UPDATE"], ["remove", "REMOVE"],
  ["listIndexes", "LIST_INDEXES"], ["createIndex", "CREATE_INDEX"],
]);

// Offline Atlas API payloads only. No credentials, project IDs or network calls.
export function atlasRoles(environment: "development" | "preview") {
  if (environment !== "development" && environment !== "preview") throw new Error("Use a trial environment");
  const db = "sdv_web_" + environment;
  return Object.entries(webRoles(db)).map(([kind, grants]) => {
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
      roleName: "sdv_" + environment + "_" + kind,
      inheritedRoles: [],
      actions: Array.from(grouped, ([action, resources]) => ({ action, resources })),
    };
  });
}
