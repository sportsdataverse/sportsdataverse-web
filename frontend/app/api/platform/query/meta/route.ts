import { requireMemberApp } from "@lib/platform/auth";
import { LIMITS, memberSubject, rateLimited } from "@lib/routeLimit";
import { dataApi, forward } from "@lib/platform/orch";

/** The Data API's freshness bootstrap, `GET /v1/meta`: `datasets["schema.table"]`
 *  is when that table's data last changed (UTC ISO-8601). */
export async function GET(req: Request) {
  const { session, deny } = await requireMemberApp();
  if (deny) return deny;
  const limited = await rateLimited(`query:${memberSubject(session.login, req)}`, LIMITS.query);
  if (limited) return limited;
  return forward(await dataApi("/v1/meta"));
}
