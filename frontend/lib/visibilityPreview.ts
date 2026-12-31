import { audience, flagOn, type FlagName, type Viewer } from "./flags.ts";
import { PRICING_TABS } from "./pricingNav.ts";
import { TIERS } from "./tiers.ts";

const roles = ["Signed out", "Signed in", "Org member", "Org admin"];
const plans = [null, ...Object.values(TIERS), { name: "scale", label: "Scale (staged)" }];
export const visitors = roles.flatMap((role, index) =>
  (index ? plans : [null]).map(plan => ({
    label: role + (index ? " · " + (plan?.label ?? "No plan") : ""),
    viewer: {
      isOrgMember: index >= 2,
      role: index === 3 ? "admin" : index === 2 ? "member" : null,
      plan: plan?.name ?? null,
    } satisfies Viewer,
  })),
);

type Route = {
  label: string;
  href: string;
  flag: FlagName;
  link?: "pricing" | "footer" | "tabs" | "guide" | "reference";
};

export const surfaces: Route[] = [
  ...PRICING_TABS,
  { label: "API reference", href: "/api-docs", flag: "api_docs" },
  { label: "OpenAPI document", href: "/api/openapi", flag: "api_docs" },
  { label: "GraphQL guide", href: "/api-docs/graphql", flag: "graphql_docs" },
  { label: "Navigation · Pricing", href: "/pricing", flag: "pricing", link: "pricing" },
  { label: "Comparison tab on Pricing", href: "/pricing/compare", flag: "pricing", link: "tabs" },
  { label: "Footer · Pricing", href: "/pricing", flag: "pricing", link: "footer" },
  { label: "Footer · Data API", href: "/api-docs", flag: "api_docs", link: "footer" },
  { label: "Reference to GraphQL guide", href: "/api-docs/graphql", flag: "graphql_docs", link: "guide" },
  { label: "Guide to API reference", href: "/api-docs", flag: "api_docs", link: "reference" },
];

// Called on the server. Return decisions, never environment values or a user's account.
export function visibility(viewer: Viewer, env: Record<string, string | undefined>) {
  return surfaces.map(({ flag, href, link }) => {
    const rule = audience(flag, env);
    const yes = (reason: string) => ({ visible: true, reason });
    const no = (reason: string) => ({ visible: false, reason });
    if (link === "guide" && !flagOn("api_docs", viewer, env)) return no("Reference page hidden");
    if (link === "reference" && !flagOn("graphql_docs", viewer, env)) return no("Guide hidden");
    if (rule.everyone) return yes("Public");
    if (link === "footer") return no("Footer needs a public release");
    // The plans landing page and top navigation have a separate member preview.
    if (flag === "pricing") {
      if (!viewer.isOrgMember) return no("Organization membership required");
      if (href === "/pricing") return yes("Member preview");
    }
    if (!flagOn(flag, viewer, env)) {
      if (!link && href === "/api-docs") return no("Redirects to the members’ reference");
      if (!rule.admin) return no("Flag off");
      if (rule.plans.length) return no("Outside the audience · plans match exactly");
      return no(rule.member ? "Organization members only" : "Organization admins only");
    }
    if (viewer.isOrgMember && viewer.role === "admin") return yes("Admin preview");
    if (viewer.isOrgMember && rule.member) return yes("Member preview");
    return yes("Exact plan match");
  });
}
export const views = ["All items", "Unavailable", "Visible", "Differences", "Pages", "Links"];
export function compareVisibility(left: ReturnType<typeof visibility>, right: ReturnType<typeof visibility>, view: string) {
  return surfaces.map((surface, i) => ({ ...surface, left: left[i], right: right[i] }))
    .filter(row => {
      switch (view) {
        case "Unavailable": return !row.left.visible;
        case "Visible": return row.left.visible;
        case "Differences": return row.left.visible !== row.right.visible;
        case "Pages": return !row.link;
        case "Links": return !!row.link;
        default: return true;
      }
    });
}
