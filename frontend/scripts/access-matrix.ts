// Save a reproducible synthetic receipt with node --experimental-strip-types scripts/access-matrix.ts >matrix.json
import { actions, personas, decision } from "../lib/accessScenarios.ts";

const enrolled = ["free", "academic-pending", "academic", "plus", "pro", "scale", "team", "commercial", "owner", "seat"];
const paid = ["plus", "pro", "scale", "team", "commercial", "owner", "seat"];
const bulk = ["pro", "scale", "team", "commercial", "owner", "seat"];
const live = ["team", "commercial", "owner", "seat"];
const expected: Record<string, string[]> = {
  page: enrolled, preview: enrolled, csv: enrolled, export: bulk,
  "portal-page": enrolled, transfer_portal: paid,
  "query-page": enrolled, graphql: ["scale", ...live], subscription: live,
  "live-page": enrolled, live, feed: live, academic: ["academic"],
  organization: ["owner", "seat"], manage: ["owner"],
};

export const open = { workspace: true, catalog: true, queries: true, live: true, feed: true };

export function matrix() {
  return personas.flatMap(persona => actions.map(action => {
    const { allowed, reason } = decision(persona.id, action.id, open);
    return {
      persona: persona.id, action: action.id, route: action.route,
      expected: expected[action.id].includes(persona.id), allowed, reason,
    };
  }));
}

if (import.meta.main) {
  const rows = matrix();
  console.log(JSON.stringify({ synthetic: true, readiness: open, rows }, null, 2));
  if (rows.some(row => row.expected !== row.allowed)) process.exitCode = 1;
}
