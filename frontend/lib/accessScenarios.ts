import { modeledPlans } from "./accessPreview.ts";
import { blocker, eligible, type Service, type Readiness } from "./planFit.ts";

// Synthetic review fixtures only. No route, session or request guard consumes these decisions.
export const personas = [
  { id: "guest", label: "Signed out", plan: null },
  { id: "signed-in", label: "Signed in without enrollment", plan: null },
  { id: "academic-pending", label: "Academic pending · Free limits", plan: "free" },
  ...modeledPlans.map(plan => ({ id: plan.name, label: plan.label, plan: plan.name })),
  { id: "owner", label: "Organization owner · Enterprise", plan: "commercial" },
  { id: "seat", label: "Active seat · Enterprise", plan: "commercial" },
  { id: "revoked", label: "Revoked seat · No personal plan", plan: null },
];

type Action = { id: string; label: string; category: string; route: string; service?: Service };
export const actions: Action[] = [
  { id: "page", route: "/workspace", label: "Open workspace", category: "Pages" },
  { id: "preview", route: "/workspace", label: "Preview historical rows", category: "Data", service: "history" },
  { id: "csv", route: "/workspace", label: "Save query rows as CSV", category: "Export", service: "history" },
  { id: "export", route: "/workspace", label: "Download a full season", category: "Export", service: "export" },
  { id: "portal-page", route: "/workspace/transfers", label: "Open transfer page", category: "Pages" },
  { id: "transfer_portal", route: "/workspace/transfers", label: "Read transfer data", category: "Data", service: "transfer_portal" },
  { id: "query-page", route: "/workspace/graphql", label: "Open query page", category: "Pages" },
  { id: "graphql", route: "/workspace/graphql", label: "Run historical GraphQL", category: "Data", service: "graphql" },
  { id: "subscription", route: "/workspace/graphql", label: "Subscribe to live scores", category: "Live", service: "subscription" },
  { id: "live-page", route: "/workspace/live", label: "Open console page", category: "Pages" },
  { id: "live", route: "/workspace/live", label: "Read live snapshots", category: "Live", service: "live" },
  { id: "feed", route: "/workspace/live", label: "Connect to live feed", category: "Live", service: "feed" },
  { id: "academic", route: "/account", label: "Use Academic limits", category: "Account" },
  { id: "organization", route: "/account", label: "Use organization access", category: "Organization" },
  { id: "manage", route: "/account", label: "Manage seats", category: "Organization" },
];

const deny = (reason: string) => ({ allowed: false, reason });
const allow = { allowed: true, reason: "Included in this scenario" };

export function decision(personaId: string, actionId: string, ready: Readiness) {
  const persona = personas.find(p => p.id === personaId);
  const action = actions.find(a => a.id === actionId);
  if (!persona || !action) return deny("Choose a listed visitor and action");
  if (persona.id === "guest") return deny("Sign in with a Data API account");
  if (persona.id === "revoked") return deny("Ask the owner for a current seat");
  const plan = modeledPlans.find(t => t.name === persona.plan);
  if (!plan) return deny("Complete Data API enrollment");
  if (!ready.workspace) return deny("Wait for workspace signup to open");
  if (action.category === "Pages") return allow;
  if (!ready.catalog) return deny("Wait for plan verification");
  if (action.id === "academic") return plan.name === "academic" ? allow : deny("Verify academic affiliation");
  if (action.id === "organization") return persona.id === "owner" || persona.id === "seat"
    ? allow : deny("Request an organization seat");
  if (action.id === "manage") return persona.id === "owner" ? allow : deny("Ask the organization owner");
  if (!action.service) return deny("Confirm the service requirement");
  if (!eligible(plan, action.service)) {
    if (action.service === "graphql") return deny("Choose Scale or higher for historical GraphQL");
    if (action.category === "Live") return deny("Choose Live or Enterprise");
    if (action.service === "export") return deny("Choose Developer or higher");
    return deny("Choose a plan with this dataset");
  }
  // Assume the modeled license, metering and sufficient balance. The live catalog is reviewed separately.
  const hold = blocker({ ...plan, available: plan.included }, action.service, ready);
  if (!hold) return allow;
  if (hold === "Workbench off") return deny("Wait for the GraphQL workbench to open");
  if (hold === "Subscriptions off") return deny("Wait for live subscriptions to open");
  if (hold === "Replay only") return deny("Use replay until a live source is configured");
  return deny("Confirm service availability");
}
