import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";
import { querySchema, queryString } from "./workspaceQuery.ts";
import { evidenceAccess } from "./workspaceEvidence.ts";

export const warehouseInput = z.strictObject({
  query: querySchema.strict(),
  season: z.string().regex(/^\d{4}$/),
}).refine(({query}) => query.column !== "season" && !!query.order && !!query.column);

export const warehousePath = ({query, season}: z.infer<typeof warehouseInput>) =>
  queryString(query) + "&season=" + season;

export async function warehousePost(req: Request, deps: WorkspaceDeps) {
  const reply = (body: unknown, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
  if (!deps.enabled) return reply({}, 404);
  const owner = await deps.owner();
  if (!owner) return reply({}, 401);
  if (req.headers.get("sec-fetch-site") !== "same-origin" ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json") return reply({}, 403);
  const input = warehouseInput.safeParse(await req.json().catch(() => null));
  if (!input.success) return reply({ message: "Check the filter, order column and row limit." }, 400);
  try {
    const usage = await deps.send({ method: "GET", path: "/v1/me/usage", owner });
    if (!usage.ok) return reply({ message: "Unable to verify access." }, usage.status);
    const access = evidenceAccess(await usage.json(), owner);
    if (access === "exhausted") return reply({ message: "Monthly query allowance used." }, 429);
    if (access !== "available") return reply({ message: "Developer or higher required." }, 403);
    const response = await deps.send({ method: "GET", owner, signal: req.signal,
      path: `/v1/me/workspace/query/${warehousePath(input.data)}` });
    if (!response.ok) return reply({ message: response.status === 429 ? "Usage limit reached." :
      "The API declined this query. Check dataset access, filters and order." }, response.status);
    const rows = (await response.json()).data;
    if (!Array.isArray(rows) || rows.length > input.data.query.limit ||
        rows.some(r => !r || typeof r !== "object" || Array.isArray(r))) throw new Error();
    deps.track?.(owner, "query");
    return reply({ rows });
  } catch {
    return reply({ message: "The data service is unavailable." }, 503);
  }
}
