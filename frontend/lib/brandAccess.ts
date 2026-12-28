import { createHmac } from "node:crypto";
import { decode, encode } from "next-auth/jwt";
import { z } from "zod";
import { brandSchema, themeSchema, resolveStyle, type Scope } from "./brandThemes.ts";
import type { WorkspaceDeps } from "./workspace.ts";

const grants = z.array(z.strictObject({ owner: z.string().min(1), brand: brandSchema })).max(32);
const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("save"), theme: themeSchema }),
  z.strictObject({ action: z.literal("open"), token: z.string().min(1).max(4096) }),
]);

export function themeScope(owner: string, raw: unknown, secret?: string, config?: string): Scope | null {
  const account = z.object({owner:z.literal(owner), metered:z.literal(true),
    tier:z.enum(["pro","scale","team","commercial"]), features:z.array(z.string())}).safeParse(raw);
  if (!owner || !secret || !account.success || !account.data.features.includes("bulk_export")) return null;
  const key = "chart-theme-v1-" + createHmac("sha256",secret).update("themes\0"+owner).digest("hex");
  const scope: Scope = { key, brands: [{id:"sdv", name:"SportsDataverse", colors:["#1556a1","#b0421a","#08755a"]}] };
  if (config) {
    try {
      for (const grant of grants.parse(JSON.parse(config))) {
        if (grant.owner !== owner) continue;
        if (scope.brands.some(b => b.id === grant.brand.id)) return null;
        scope.brands.push(grant.brand);
      }
    } catch { return null; }
  }
  return scope;
}

type Dependencies = WorkspaceDeps & { secret?: string; config?: string };
export async function themePost(req: Request, deps: Dependencies) {
  const reply = (data: unknown, status = 200) => Response.json(data, {status,headers:{"Cache-Control":"private, no-store"}});
  if (!deps.enabled || !deps.secret) return reply(null,404);
  if (req.headers.get("sec-fetch-site") !== "same-origin" ||
      req.headers.get("content-type")?.split(";")[0] !== "application/json") return reply(null,403);
  const owner = await deps.owner();
  if (!owner) return reply(null,401);
  if (Number(req.headers.get("content-length")) > 8192) return reply(null,413);
  const payload = await req.text().catch(() => "");
  if (payload.length > 8192) return reply(null,413);
  let input;
  try { input = command.parse(JSON.parse(payload)); } catch { return reply(null,400); }
  try {
    const usage = await deps.send({ owner, method:"GET", path:"/v1/me/usage" });
    if (!usage.ok) return reply(null,503);
    const scope = themeScope(owner,await usage.json(),deps.secret,deps.config);
    if (!scope || req.headers.get("x-theme") !== scope.key) return reply(null,403);
    const options = {secret:deps.secret,salt:"theme:"+scope.key};
    if (input.action === "save") {
      if (!resolveStyle(scope,input.theme)) return reply(null,403);
      return reply({token:await encode({...options,token:{theme:input.theme},maxAge:86400})});
    }
    const data = await decode({...options,token:input.token}).catch(() => null);
    const theme = themeSchema.safeParse(data?.theme);
    return theme.success && resolveStyle(scope,theme.data) ? reply(theme.data) : reply(null,403);
  } catch { return reply(null,503); }
}
