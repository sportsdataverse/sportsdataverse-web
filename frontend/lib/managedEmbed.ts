import { createHash } from "node:crypto";
import { z } from "zod";
import { publicCharts } from "./publicCharts.ts";
import { renderEmbed } from "./renderEmbed.ts";

const route = z.object({ id: z.uuid(), version: z.string().regex(/^[1-9]\d{0,7}$/) });
const approval = z.object({
  id: z.uuid(), version: z.number().int().positive(), organization: z.string().min(1),
  active: z.literal(true), tier: z.literal("commercial"), redistributionApproved: z.literal(true),
  startsAt: z.date(), endsAt: z.date(), origins: z.array(z.string()).max(100),
  chart: z.string(), digest: z.string(), fields: z.array(z.string()).max(64),
  brand: z.string().trim().regex(/^[A-Za-z0-9 .-]{1,20}$/), palette: z.enum(["blue", "green", "orange"]),
});

export type Delivery = { id: string; version: number; origin: string };
export type EmbedStore = {
  // Consume one origin-bound short-lived proof atomically on GET. OPTIONS
  // checks the same contract but never receives a browser credential.
  authorize: (scope: Delivery, digest: string | null, now: Date) => Promise<unknown>;
  record: (scope: Delivery, status: "served" | "denied" | "failed") => Promise<void>;
};

export async function managedEmbed(req: Request, params: unknown, store?: EmbedStore) {
  const headers = new Headers({ "Cache-Control": "private, no-store", Vary: "Origin", "X-Content-Type-Options": "nosniff" });
  const denied = () => new Response(null, { status: 404, headers });
  const parsed = route.safeParse(params);
  const origin = req.headers.get("origin");
  const preflight = req.method === "OPTIONS";
  if (!store || !parsed.success || new URL(req.url).search || !origin || !URL.canParse(origin) ||
      new URL(origin).origin !== origin || !origin.startsWith("https://") ||
      (preflight ? req.headers.get("access-control-request-method") !== "GET" : req.method !== "GET")) return denied();
  const token = /^Bearer ([A-Za-z0-9_-]{43,128})$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!preflight && !token) return denied();
  const scope = { id: parsed.data.id, version: Number(parsed.data.version), origin };
  const now = new Date();
  let status: "served" | "denied" | "failed" = "denied";
  try {
    const digest = preflight ? null : createHash("sha256").update(token!).digest("hex");
    const result = approval.safeParse(await store.authorize(scope, digest, now));
    if (!result.success) return denied();
    const grant = result.data;
    const chart = publicCharts.find(row => row.id === grant.chart && row.source.digest === grant.digest);
    if (!chart || grant.id !== scope.id || grant.version !== scope.version || !grant.origins.includes(origin) ||
        grant.startsAt > now || grant.endsAt <= now ||
        !["season", "team_abbreviation", "stat_name", "value"].every(key => grant.fields.includes(key))) return denied();
    if (preflight) {
      headers.set("Access-Control-Allow-Origin", origin);
      headers.set("Access-Control-Allow-Methods", "GET");
      headers.set("Access-Control-Allow-Headers", "Authorization");
      return new Response(null, { status: 204, headers });
    }
    const image = await renderEmbed(chart, { brand: grant.brand, palette: grant.palette });
    if (grant.endsAt.getTime() <= Date.now()) return denied();
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Content-Type", "image/png");
    status = "served";
    return new Response(image, { headers });
  } catch {
    status = "failed";
    return denied();
  } finally {
    if (!preflight) await store.record(scope, status).catch(() => {});
  }
}
