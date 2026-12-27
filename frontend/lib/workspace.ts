import type { OwnerCall } from "./accountApi.ts";

export const leagues = ["cfb", "nfl", "nba", "wnba", "mbb", "wbb"] as const;
export type WorkspaceDeps = {
  enabled: boolean;
  owner: () => Promise<string | undefined>;
  send: (call: OwnerCall) => Promise<Response>;
};

export function datasetPath(body: Record<string, unknown>): OwnerCall["path"] | null {
  const league = body.league;
  if (typeof league !== "string" || !leagues.some((v) => v === league)) return null;
  if (body.action === "catalog") return `/v1/me/workspace/${league}/tables`;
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
  const path = body && typeof body === "object" ? datasetPath(body) : null;
  if (!path) return problem("Choose a supported league and dataset.", 400);
  try {
    const result = await deps.send({ method: "GET", path, owner });
    if (!result.ok) {
      const detail = (await result.json().catch(() => null))?.detail;
      const fallback = result.status === 429 ? "Your usage limit was reached. Check your account." : "Unable to load this dataset.";
      return problem(result.status < 500 && typeof detail?.message === "string" ? detail.message : fallback, result.status);
    }
    const payload = await result.json();
    if (!Array.isArray(payload?.tables) || !payload.tables.every((t: unknown) => typeof t === "string")) {
      return problem("Dataset list unavailable.", 502);
    }
    return Response.json({ tables: payload.tables }, { headers: privateHeaders });
  } catch {
    return problem("The data service is unavailable. Try again shortly.", 503);
  }
}
