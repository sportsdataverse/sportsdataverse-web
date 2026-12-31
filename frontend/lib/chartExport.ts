import sharp from "sharp";
import { z } from "zod";
import { chartLook, chartSchema, chartSvg } from "./chartStudio.ts";
import { canRank } from "./statTables.ts";
import type { WorkspaceDeps } from "./workspace.ts";

const payload = z.object({ chart: chartSchema, look: chartLook.optional(), format: z.enum(["svg", "png"]) });

// Work only from the customer's bounded numeric preview. No extra metered
// data reads, server-side XML inputs, chart storage or external resources.
export async function chartPost(req: Request, deps: WorkspaceDeps) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const error = (status: number, message: string) => Response.json({ message }, { status, headers });
  if (!deps.enabled) return error(404, "Workspace unavailable.");
  const owner = await deps.owner();
  if (!owner) return error(401, "Sign in to export.");
  if (!req.headers.get("content-type")?.startsWith("application/json")) return error(415, "JSON required.");
  if (Number(req.headers.get("content-length")) > 65536) return error(413, "Chart too large.");
  let input: unknown;
  try {
    const body = await req.text();
    if (body.length > 65536) return error(413, "Chart too large.");
    input = JSON.parse(body);
  } catch {
    return error(400, "Invalid chart payload.");
  }
  const result = payload.safeParse(input);
  if (!result.success) return error(400, "Check the chart settings.");
  try {
    const usage = await deps.send({ owner, path: "/v1/me/usage", method: "GET" });
    if (!usage.ok) return error(usage.status, "Could not verify your plan.");
    const account = await usage.json();
    if (account.owner !== owner || account.metered !== true || !canRank(account.tier)) {
      return error(403, "Chart exports start on Hobby.");
    }
    const { chart, format } = result.data;
    const svg = chartSvg(chart, undefined, result.data.look);
    const file = format === "svg" ? svg : new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
    return new Response(file, { headers: {
      ...headers,
      "Content-Type": format === "svg" ? "image/svg+xml" : "image/png",
      "Content-Disposition": `attachment; filename="${chart.query.league}-${chart.query.table}.${format}"`,
    }});
  } catch {
    return error(503, "Could not export this chart. Try again later.");
  }
}
