import type { OwnerCall } from "./accountApi.ts";

import { leagueNames as leagues, querySchema, queryString } from "./workspaceQuery.ts";
export { leagues };
export type WorkspaceDeps = {
  enabled: boolean;
  owner: () => Promise<string | undefined>;
  send: (call: OwnerCall) => Promise<Response>;
  track?: (owner: string, action: "query" | "save" | "export", tier?: unknown) => void;
};

export function datasetPath(body: Record<string, unknown>): OwnerCall["path"] | null {
  const league = body.league;
  if (typeof league !== "string" || !leagues.some((v) => v === league)) return null;
  if (body.action === "catalog") return `/v1/me/workspace/${league}/tables`;
  if (body.action === "query") {
    const q = querySchema.safeParse(body);
    if (q.success) return `/v1/me/workspace/query/${queryString(q.data)}`;
  }
  return null;
}

const privateHeaders = { "Cache-Control": "private, no-store" };
function problem(message: string, status: number) {
  return Response.json({ message }, { status, headers: privateHeaders });
}

export async function workspacePost(req: Request, deps: WorkspaceDeps) {
  if (!deps.enabled) return problem("Workspace unavailable.", 404);
  const owner = await deps.owner();
  if (!owner) return problem("Sign in again to use the workspace.", 401);
  const body = await req.json().catch(() => null);
  // CSV is generated in the browser. Accept a same-origin download start
  // only, with no query state or download contents in the event.
  if (deps.track && body?.action === "csv_export" && Object.keys(body).length === 1 &&
      req.headers.get("sec-fetch-site") === "same-origin" &&
      req.headers.get("content-type")?.split(";")[0] === "application/json") {
    deps.track(owner, "export");
    return new Response(null, { status: 204, headers: privateHeaders });
  }
  const path = body && typeof body === "object" ? datasetPath(body) : null;
  if (!path) return problem("Choose a supported league and dataset.", 400);
  try {
    const result = await deps.send({ method: "GET", path, owner });
    if (!result.ok) {
      const detail = (await result.json().catch(() => null))?.detail;
      const fallback = result.status === 400 ? "Check the column names, indexed filters and row limit." : result.status === 429 ? "Your usage limit was reached. Check your account." : "Unable to load this dataset.";
      return problem(result.status < 500 && typeof detail?.message === "string" ? detail.message : fallback, result.status);
    }
    const payload = await result.json();
    if (body.action === "query") {
      if (!Array.isArray(payload?.data) || payload.data.length > body.limit ||
          !payload.data.every((row: unknown) => row && typeof row === "object" && !Array.isArray(row))) return problem("Invalid result.", 502);
      deps.track?.(owner, "query");
      return Response.json({ data: payload.data, modified: result.headers.get("last-modified"), countCsv: Boolean(deps.track) }, { headers: privateHeaders });
    }
    if (!Array.isArray(payload?.tables) || !payload.tables.every((t: unknown) => typeof t === "string")) {
      return problem("Dataset list unavailable.", 502);
    }
    return Response.json({ tables: payload.tables }, { headers: privateHeaders });
  } catch {
    return problem("The data service is unavailable. Try again shortly.", 503);
  }
}
