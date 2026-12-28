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
  z.object({ action: z.literal("resume"), id }).strict(),
  z.object({ action: z.literal("retry"), id }).strict(),
  z.object({ action: z.literal("comparison"), id }).strict(),
  z.object({ action: z.literal("weekly"), id, hour: z.number().int().min(0).max(23),
    zone: z.string().min(1).max(80), weekday: z.number().int().min(0).max(6) }).strict(),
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
const recovery = z.object({ items: z.array(z.object({ query_id: id,
  next_action: z.enum(["check_plan", "review_query_or_access", "resume"]) })) });
const comparison = z.object({ query_id: id, stale: z.boolean(), report: z.object({
  source_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  points: z.record(z.string(), z.number().int()),
  change: z.record(z.string(), z.number().int().nullable()),
}).nullable() });
export type Comparison = z.infer<typeof comparison>;
export type Schedule = z.infer<typeof schedule> & {
  next_action?: z.infer<typeof recovery>["items"][number]["next_action"];
};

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
      if (!mail.ok && !(mail.status === 404 && jobs?.ok)) return fail(mail.status);
      // Keep the private schedule available without email and vice versa.
      const rows: Schedule[] | null = jobs?.ok ? schedules.parse(await jobs.json()).items : null;
      if (rows?.some(row => row.status.endsWith("_expired"))) {
        const r = await deps.send({ method:"POST", path:"/v1/me/schedules", owner, body:{ action:"recovery" } }).catch(() => null);
        if (r?.ok) {
          const { items } = recovery.parse(await r.json());
          for (const row of rows) row.next_action = items.find(i => i.query_id === row.query_id)?.next_action;
        }
      }
      return Response.json({ mail: mail.ok ? notices.parse(await mail.json()) : { items: [], available: false },
        jobs: rows }, { headers });
    }
    const job = !["enable","disable","download"].includes(body.action);
    const res = await run(job ? "/v1/me/schedules" : "/v1/me/reports");
    if (!res.ok) return fail(res.status);
    if (body.action === "comparison") {
      const data = comparison.parse(await res.json());
      return data.query_id === body.id ? Response.json(data, { headers }) : fail(502);
    }
    if (body.action === "download") {
      // Preserve JSON integer precision. No owner, query or credential in the filename.
      if (!res.headers.get("content-type")?.startsWith("application/json")) return fail(502);
      return new Response(res.body, { headers: { ...headers, "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="sdv-report.json"' } });
    }
    return Response.json({ ok: true }, { headers });
  } catch { return fail(503); }
}
