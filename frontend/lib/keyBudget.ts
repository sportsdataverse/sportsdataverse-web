import { z } from "zod";
import { KEY_ID, canDesignate, type KeysDeps } from "./accountKeys.ts";

const calls = z.int().nonnegative();
const ceiling = calls.max(2147483647).nullable();
const input = z.strictObject({ key_id: z.string().regex(KEY_ID), ceiling });
const usage = z.object({ owner: z.string(), tier: z.string(), metered: z.literal(true), quota: calls });
const balance = z.object({
  ceiling, used: calls, remaining: calls, account_remaining: calls,
}).refine(b => b.remaining === (b.ceiling === null
  ? b.account_remaining : Math.min(b.account_remaining, Math.max(b.ceiling - b.used, 0))));

export type KeyBudget = z.infer<typeof balance> & { quota: number };

function paidQuota(account: unknown, owner: string) {
  const u = usage.safeParse(account);
  return u.success && canDesignate(u.data, owner) ? u.data.quota : null;
}

export function budgetFor(account: unknown, owner: string, raw: unknown): KeyBudget | null {
  const quota = paidQuota(account, owner);
  const b = balance.safeParse(raw);
  if (quota === null || !b.success || b.data.account_remaining > quota) return null;
  return { ...b.data, quota };
}

const refuse = (status: number) => Response.json({
  ok: false, message: status === 422 ? "Use a whole number from zero through your monthly quota." :
    "Could not confirm the key budget. Refresh your account to check the current limit.",
}, { status, headers: { "Cache-Control": "private, no-store" } });

export async function setBudget(req: Request, deps: KeysDeps, enabled: boolean) {
  if (!enabled || !deps.enabled) return refuse(404);
  if (req.method !== "PUT" || req.headers.get("origin") !== new URL(req.url).origin) return refuse(403);
  if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return refuse(415);
  const owner = await deps.owner();
  if (!owner) return refuse(401);
  const limited = await deps.limited(owner);
  if (limited) return limited;
  const update = input.safeParse(await req.json().catch(() => null));
  if (!update.success) return refuse(422);
  try {
    const res = await deps.send(owner, "GET", "/v1/me/usage");
    if (!res.ok) return refuse(res.status === 403 ? 403 : 503);
    const account = await res.json();
    const quota = paidQuota(account, owner);
    if (quota === null) return refuse(403);
    if (update.data.ceiling !== null && update.data.ceiling > quota) return refuse(422);
    // The API checks that the key is active and still belongs to this owner under lock.
    const saved = await deps.send(owner, "PUT", "/v1/me/keys", update.data);
    if (!saved.ok) return refuse([403, 404, 422, 429].includes(saved.status) ? saved.status : 503);
    const budget = budgetFor(account, owner, (await saved.json())?.budget);
    if (!budget || budget.ceiling !== update.data.ceiling) return refuse(503);
    return Response.json({ ok: true, budget }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return refuse(503);
  }
}
