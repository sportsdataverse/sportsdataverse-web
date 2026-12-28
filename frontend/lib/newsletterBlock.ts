import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";
import { identifier } from "./workspaceQuery.ts";

const binding = z.strictObject({
  id: z.string().regex(/^[a-f0-9]{32}$/), match: identifier, equals: z.string().trim().min(1).max(120), column: identifier,
});
export const blockRequest = binding.extend({ action: z.literal("previewBlock") });
export const template = binding.extend({ before: z.string().max(1000), after: z.string().max(1000) });
export type Draft = z.infer<typeof template>;
export type Snapshot = { value: number; asOf: string; expires: number; source: string };
const sources = z.object({ items: z.array(z.object({
  id: z.string(), name: z.string().max(80), query: z.object({ league: identifier, table: identifier }),
})) });
const schedules = z.object({ items: z.array(z.object({
  query_id: z.string(), status: z.string(), last_at: z.iso.datetime({ offset: true }).nullable(),
})) });
const data = z.object({ data: z.array(z.record(z.string(), z.unknown())).max(250) });

// The scheduler authorizes the current owner and returns rows without a timestamp.
// Bracket the read with schedule metadata to detect a refresh racing this preview.
export async function previewBlock(owner: string, target: z.infer<typeof blockRequest>, deps: WorkspaceDeps) {
  const usage = await deps.send({ method: "GET", owner, path: "/v1/me/usage" });
  const account = usage.ok && await usage.json();
  if (account?.owner !== owner || account.metered !== true || !["pro","scale","team","commercial"].includes(account.tier)
    || !Array.isArray(account.features) || !account.features.includes("bulk_export")) return null;
  async function read(path: "/v1/me/schedules" | "/v1/me/projects", body: object) {
    const res = await deps.send({ method: "POST", owner, path, body });
    return res.ok ? res.json() : null;
  }
  async function timestamp() {
    const current = schedules.parse(await read("/v1/me/schedules", { action: "list" }));
    const job = current.items.find(j => j.query_id === target.id);
    return job?.status === "completed" ? job.last_at : null;
  }
  const projects = sources.parse(await read("/v1/me/projects", { action: "list" }));
  const saved = projects.items.find(q => q.id === target.id);
  if (!saved) return null;
  const asOf = await timestamp();
  if (!asOf) return null;
  const expires = Date.parse(asOf) + 86400000;
  if (Date.parse(asOf) > Date.now() || Date.now() >= expires) return null;
  const result = data.parse(await read("/v1/me/schedules", { action: "result", id: target.id }));
  const matches = result.data.filter(row => {
    const v = row[target.match];
    return Object.hasOwn(row, target.match) && (typeof v === "string" || (typeof v === "number" && Number.isSafeInteger(v)))
      && String(v) === target.equals;
  });
  if (matches.length !== 1 || !Object.hasOwn(matches[0], target.column)) return null;
  const value = matches[0][target.column];
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) return null;
  if (asOf !== await timestamp() || Date.now() >= expires) return null;
  const source = saved.name + " · " + saved.query.league + "." + saved.query.table + " · " + target.column;
  return { source, asOf, expires, value } satisfies Snapshot;
}

function escapeHtml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

export function newsletterCopy(draft: Draft, snap: Snapshot | null, reviewed: boolean, now: number) {
  if (!reviewed || !snap || now >= snap.expires) return null;
  const body = draft.before + snap.value + draft.after;
  const citation = snap.source + " · Report run " + snap.asOf;
  // The statistic stays readable in text-only clients, without an image or remote asset.
  return { plain: body + "\n" + citation,
    html: "<p>" + escapeHtml(body).replaceAll("\n", "<br>") + "</p><p><small>" + escapeHtml(citation) + "</small></p>" };
}
