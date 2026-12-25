import { requireMemberApp } from "@lib/platform/auth";
import { LIMITS, memberSubject, rateLimited } from "@lib/routeLimit";
import { duplicateKeys } from "@lib/platform/queryKeys";
import { dataApi } from "@lib/platform/orch";

/**
 * Generic member-gated query passthrough to `GET /v1/{schema}/{table}`.
 * Everything except schema/table is forwarded verbatim (filters, select,
 * order, limit, offset, format=csv) — the Data API validates identifiers
 * against information_schema, so the proxy stays dumb.
 */
export async function GET(req: Request) {
  const { session, deny } = await requireMemberApp();
  if (deny) return deny;
  const limited = await rateLimited(`query:${memberSubject(session.login, req)}`, LIMITS.query);
  if (limited) return limited;
  const url = new URL(req.url);
  const schema = url.searchParams.get("schema") ?? "";
  const table = url.searchParams.get("table") ?? "";
  const ident = /^[a-z_][a-z0-9_]*$/;
  if (!ident.test(schema) || !ident.test(table)) {
    return Response.json({ message: "invalid schema/table" }, { status: 400 });
  }
  if (duplicateKeys(url.searchParams.keys()).size) {
    return Response.json({ message: "Duplicate query parameters" }, { status: 400 });
  }
  url.searchParams.delete("schema");
  url.searchParams.delete("table");
  const params = Object.fromEntries(url.searchParams);
  const upstream = await dataApi(`/v1/${schema}/${table}`, {
    searchParams: params,
  });
  // Pass CSV straight through (download); JSON via text keeps status intact.
  const headers = new Headers({
    "Content-Type": upstream.headers.get("content-type") ?? "application/json",
  });
  const disposition = upstream.headers.get("content-disposition");
  if (disposition) headers.set("Content-Disposition", disposition);
  return new Response(upstream.body, { status: upstream.status, headers });
}
