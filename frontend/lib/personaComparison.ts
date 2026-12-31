import { actions, decision, personas } from "./accessScenarios.ts";
import { SITE } from "./metadata.ts";
import type { Readiness } from "./planFit.ts";

const open: Readiness = { catalog: true, workspace: true, queries: true, live: true, feed: true };
export const destinations = [...new Set(actions.map(a => a.route))];
export type PersonaQuery = Record<string, string | string[] | undefined>;
type Pair = { left: string; right: string; route: string };

export function readPair({ left, right, route }: PersonaQuery): Pair {
  return {
    left: personas.find(p => p.label === left)?.id ?? "guest",
    right: personas.find(p => p.label === right)?.id ?? "free",
    route: destinations.find(d => d === route) ?? "/workspace",
  };
}

export function scenarioLink(pair: Pair) {
  const left = personas.find(p => p.id === pair.left);
  const right = personas.find(p => p.id === pair.right);
  if (!left || !right || !destinations.includes(pair.route)) throw new Error("Unknown scenario");
  // Rebuild from public fixture labels only. Never copy an admin URL or flag state.
  const params = new URLSearchParams({ left: left.label, right: right.label, route: pair.route });
  return SITE + "/platform/admin/access?" + params + "#personas";
}

export function comparePersonas(pair: Pair, readiness: Readiness, differences: boolean) {
  const rows = actions.filter(a => a.route === pair.route).map(action => {
    const results = [pair.left, pair.right].map(id => {
      const modeled = decision(id, action.id, open);
      const current = decision(id, action.id, readiness);
      return { ...modeled, hold: modeled.allowed && !current.allowed ? current.reason : null };
    });
    const [a, b] = results;
    return {
      action, results,
      changed: a.allowed !== b.allowed || a.reason !== b.reason || a.hold !== b.hold,
    };
  });
  const categories = [...new Set(rows.map(r => r.action.category))].map(category => {
    const group = rows.filter(r => r.action.category === category);
    return { category, total: group.length, changed: group.filter(r => r.changed).length };
  });
  return { categories, rows: differences ? rows.filter(r => r.changed) : rows };
}
