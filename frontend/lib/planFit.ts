import type { Dataset, DisplayPlan } from "./planCatalog.ts";
export type Service =
  Dataset | "history" | "graphql" | "live" | "feed" | "subscription" | "export";
export const services: Record<Service, string> = {
  history: "Historical REST",
  game_reports: "NBA game reports",
  transfer_portal: "Basketball transfers",
  player_projections: "Basketball projections",
  graphql: "Historical GraphQL",
  live: "Live snapshots",
  feed: "Live feed console",
  subscription: "GraphQL subscriptions",
  export: "Season exports",
};
export type Readiness = {
  catalog: boolean;
  workspace: boolean;
  queries: boolean;
  live: boolean;
  feed: boolean;
  schedules?: boolean;
};
export function eligible(t: DisplayPlan, s: Service) {
  const stream =
    (t.name === "team" || t.name === "commercial") && t.live && t.streams > 0;
  const graph = t.graphql && ["scale", "team", "commercial"].includes(t.name);
  switch (s) {
    case "history":
      return true;
    case "game_reports":
    case "player_projections":
    case "transfer_portal":
      return t.included.includes(s);
    case "export":
      return (
        t.bulkExport && ["pro", "scale", "team", "commercial"].includes(t.name)
      );
    case "graphql":
      return graph;
    case "live":
    case "feed":
      return stream;
    case "subscription":
      return stream && graph;
  }
}
export function blocker(t: DisplayPlan, s: Service, r: Readiness) {
  if (!r.catalog) return "Plan service unavailable";
  if (!eligible(t, s)) return "Outside plan";
  if (!r.workspace) return "Workspace closed";
  if (
    (s === "game_reports" ||
      s === "transfer_portal" ||
      s === "player_projections") &&
    !t.available.includes(s)
  )
    return "Dataset unavailable";
  if ((s === "graphql" || s === "subscription") && !r.queries)
    return "Workbench off";
  if (s === "subscription" && !r.live) return "Subscriptions off";
  if (s === "feed" && !r.feed) return "Replay only";
  return null;
}

export function ownerDataset(
  plan: DisplayPlan | undefined,
  dataset: Dataset,
  ready: Readiness,
  features: string[],
) {
  return Boolean(
    plan && features.includes(dataset) && !blocker(plan, dataset, ready),
  );
}

/** Staff diagnostics describe service holds, not normal differences between tiers. */
export function serviceHolds(plans: DisplayPlan[], ready: Readiness) {
  const teams = {
    "Plan service unavailable": "Data API",
    "Workspace closed": "Web platform",
    "Dataset unavailable": "Data engineering",
    "Workbench off": "Web platform",
    "Subscriptions off": "GraphQL",
    "Replay only": "Live data",
  };
  return (Object.keys(services) as Service[]).flatMap((service) => {
    const affected = plans.filter(
      (plan) => eligible(plan, service) && blocker(plan, service, ready),
    );
    if (!affected.length) return [];
    const reason = blocker(affected[0], service, ready);
    if (!reason || reason === "Outside plan") return [];
    return [
      {
        service,
        reason,
        team: teams[reason],
        plans: affected.map((plan) => plan.label),
      },
    ];
  });
}

/** Classify saved reads for a downgrade preview. The API rechecks the exact source on each run. */
export function queryService(table: string): Service {
  if (table.startsWith("game_report")) return "game_reports";
  if (table.startsWith("portal_")) return "transfer_portal";
  if (
    table.startsWith("projected_box") ||
    table.startsWith("preseason_outlook")
  )
    return "player_projections";
  return "history";
}
export type Traffic = {
  games: number;
  days: number;
  minutes: number;
  refreshes: number;
  pages: number;
};
export function forecast({ games, days, minutes, refreshes, pages }: Traffic) {
  if (
    ![games, days, minutes, refreshes, pages].every(
      (n) => Number.isSafeInteger(n) && n > 0,
    ) ||
    days > 31 ||
    minutes > 1440
  )
    return null;
  const peak = games * refreshes * pages,
    month = peak * minutes * days;
  return Number.isSafeInteger(month) ? { peak, month } : null;
}
export function constraints(
  t: DisplayPlan,
  s: Service,
  load: NonNullable<ReturnType<typeof forecast>>,
  r: Readiness,
) {
  const issues = [blocker(t, s, r)];
  if (load.peak > t.perMinute) issues.push("Minute limit exceeded");
  if (load.month > t.monthlyCalls) issues.push("Monthly limit exceeded");
  return issues.filter(Boolean).join(" · ") || "Fits listed limits";
}
export function preview(
  t: DisplayPlan,
  s: Service,
  rows: number,
  r: Readiness,
) {
  const reason = blocker(t, s, r);
  if (reason) return "Pause · " + reason;
  return t.maxRows !== null && rows > t.maxRows
    ? "Edit · reduce rows per page"
    : "Continue · subject to dataset access";
}
