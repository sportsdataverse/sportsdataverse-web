import type { WorkspaceDeps } from "./workspace.ts";

export function reportReply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export function reportError(message: string, status: number) {
  return reportReply({ message }, status);
}

// Only server-owned report definitions supply paths and columns. Resolve both
// account and catalog again on every run, including requests from stale tabs.
export async function reportAccess(deps: WorkspaceDeps, feature: string) {
  if (!deps.enabled) return reportError("Workspace unavailable.", 404);
  const owner = await deps.owner();
  if (!owner) return reportError("Please sign in again.", 401);
  const send = (path: `/v1/me/${string}`) => deps.send({ owner, method: "GET", path });
  const usage = await send("/v1/me/usage");
  if (!usage.ok) return reportError("Could not verify plan.", usage.status);
  const account = await usage.json();
  if (account?.owner !== owner || account.metered !== true ||
      !["plus", "pro", "scale", "team", "commercial"].includes(account.tier) ||
      !Array.isArray(account.features) || !account.features.includes(feature)) {
    return reportError("This report is unavailable on your current plan.", 403);
  }
  async function catalog(league: string) {
    const response = await send(`/v1/me/workspace/${league}/tables`);
    if (!response.ok) return reportError("Unable to check available datasets.", response.status);
    const { tables } = await response.json();
    if (!Array.isArray(tables) || !tables.every(t => typeof t === "string")) return reportError("Unexpected catalog.", 502);
    return tables as string[];
  }
  return {
    catalog,
    features: new Set<string>(account.features),
    developer: ["pro", "scale", "team", "commercial"].includes(account.tier),
    async read(league: string, table: string, params: URLSearchParams, limit: number) {
      const tables = await catalog(league);
      if (tables instanceof Response) return tables;
      if (!tables.includes(table)) return reportError("This source is not available yet.", 404);
      params.set("limit", String(limit));
      const response = await send(`/v1/me/workspace/query/${league}/${table}?${params}`);
      if (!response.ok) return reportError(response.status === 429 ? "Usage limit reached." : "Report unavailable.", response.status);
      const body = await response.json();
      if (!Array.isArray(body?.data) || body.data.length > limit) return reportError("Invalid report data.", 502);
      return { rows: body.data as unknown[], more: Boolean(body.next || body.next_cursor) || body.data.length === limit ||
        (typeof body.count === "number" && body.count > body.data.length) };
    },
  };
}
