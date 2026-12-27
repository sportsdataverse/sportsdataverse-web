import { z } from "zod";
import { identifier, leagueNames } from "./workspaceQuery.ts";
import type { WorkspaceDeps } from "./workspace.ts";

const selection = z.object({
  league: z.enum(leagueNames), table: identifier,
  season: z.string().regex(/^\d{4}$/).transform(Number).pipe(z.number().min(1850).max(2100)),
  format: z.enum(["csv", "parquet"]),
});
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const error = (status: number, message: string) => new Response(message, {status, headers});

export async function seasonExport(req: Request, deps: WorkspaceDeps) {
  if (!deps.enabled) return error(404, "Workspace unavailable.");
  const owner = await deps.owner();
  if (!owner) return error(401, "Sign in again before downloading.");
  if (!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return error(415, "Use the workspace download form.");
  }
  const form = await req.formData().catch(() => null);
  const parsed = selection.safeParse(form && Object.fromEntries(form));
  if (!parsed.success) return error(400, "Choose a dataset, four-digit season and format.");
  const {league,table,season,format} = parsed.data;
  const mime = format === "csv" ? "text/csv" : "application/vnd.apache.parquet";
  try {
    // The API rechecks the current tier, dataset license and quota on every download.
    const upstream = await deps.send({
      owner, method:"GET", timeoutMs: 300000, signal:req.signal,
      path:`/v1/me/workspace/export/${league}/${table}?season=${season}&format=${format}`,
    });
    if (upstream.status !== 200 || !upstream.body || upstream.headers.get("content-type")?.split(";")[0] !== mime) {
      await upstream.body?.cancel();
      const status = upstream.ok ? 502 : upstream.status;
      return error(status, status === 403 ? "This export is unavailable for your plan or dataset."
        : status === 429 ? "Your usage limit was reached. Check your account."
        : "Export unavailable. Choose a table with a season column and try again.");
    }
    const responseHeaders = new Headers(headers);
    responseHeaders.set("Content-Type", mime);
    responseHeaders.set("Content-Disposition", `attachment; filename="${league}_${table}_${season}.${format}"`);
    const modified = upstream.headers.get("last-modified");
    if (modified) responseHeaders.set("Last-Modified",modified);
    // Preserve stream backpressure and propagate cancellation to the API.
    deps.track?.(owner, "export");
    return new Response(upstream.body, {headers:responseHeaders});
  } catch {
    return error(503, "The data service could not start your export.");
  }
}
