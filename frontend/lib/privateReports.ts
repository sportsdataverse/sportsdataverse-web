import { blockRequest, previewBlock } from "./newsletterBlock.ts";
import { z } from "zod";
import type { WorkspaceDeps } from "./workspace.ts";

const id = z.string().length(32).regex(/^[a-f0-9]+$/);
const command = z.discriminatedUnion("action", [
  blockRequest,
  z.object({ action: z.literal("list") }).strict(),
  z.object({ action: z.literal("enable"), id }).strict(),
  z.object({ action: z.literal("disable"), id }).strict(),
  z.object({ action: z.literal("pause"), id }).strict(),
  z.object({ action: z.literal("save"), id, hour: z.number().int().min(0).max(23),
    zone: z.string().min(1).max(80), weekday: z.number().int().min(0).max(6).nullable() }).strict(),
  z.object({ action: z.literal("download"), id, token: z.string().length(64).regex(/^[a-f0-9]+$/) }).strict(),
]);

const notice = z.object({ query_id: id, state: z.string(), attempts: z.number(), attempted_at: z.string().nullable() });
const schedule = z.object({ query_id: id, status: z.string(), next_at: z.string().nullable(), last_at: z.string().nullable(),
  zone: z.string(), hour: z.number(), weekday: z.number().nullable() });
const notices = z.object({ items: z.array(notice), available: z.boolean() });
const schedules = z.object({ items: z.array(schedule) });
export type Notices = z.infer<typeof notices>;
export type Schedule = z.infer<typeof schedule>;

export function reportLink(hash: string) {
  const [key, token, ...rest] = hash.slice(1).split(".");
  const parsed = command.safeParse({ action: "download", id: key, token });
  return !rest.length && hash.startsWith("#") && parsed.success ? parsed.data : null;
}

export async function privateReportPost(req: Request, deps: WorkspaceDeps, newsletter = false) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const fail = (status: number) => Response.json({}, { status, headers });
  if (!deps.enabled) return fail(404);
  const owner = await deps.owner();
  if (!owner) return fail(401);
  if (req.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return fail(415);
  const parsed = command.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400);
  const body = parsed.data;
  if (body.action === "previewBlock") {
    if (!newsletter) return fail(404);
    try {
      const current = await previewBlock(owner, body, deps);
      return current ? Response.json(current, { headers }) : fail(404);
    } catch { return fail(503); }
  }
  const run = (path: "/v1/me/reports" | "/v1/me/schedules") =>
    deps.send({ method: "POST", path, owner, body });
  try {
    if (body.action === "list") {
      const [mail, jobs] = await Promise.all([run("/v1/me/reports"), run("/v1/me/schedules").catch(() => null)]);
      if (!mail.ok) return fail(mail.status);
      // Keep opt-out available if the scheduler has been turned off.
      return Response.json({ mail: notices.parse(await mail.json()),
        jobs: jobs?.ok ? schedules.parse(await jobs.json()).items : null }, { headers });
    }
    const job = body.action === "pause" || body.action === "save";
    const res = await run(job ? "/v1/me/schedules" : "/v1/me/reports");
    if (!res.ok) return fail(res.status);
    if (body.action === "download") {
      // Preserve JSON integer precision. No owner, query or credential in the filename.
      if (!res.headers.get("content-type")?.startsWith("application/json")) return fail(502);
      return new Response(res.body, { headers: { ...headers, "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="sdv-report.json"' } });
    }
    return Response.json({ ok: true }, { headers });
  } catch { return fail(503); }
}
