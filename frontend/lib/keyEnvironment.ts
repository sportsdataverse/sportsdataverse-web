import { z } from "zod";
import {
  KEY_ID,
  KEY_ENVIRONMENTS,
  canDesignate,
  type KeysDeps,
} from "./accountKeys.ts";

const designation = z.strictObject({
  key_id: z.string().regex(KEY_ID),
  environment: z.enum(KEY_ENVIRONMENTS),
});
const refuse = (status: number) =>
  Response.json(
    {
      ok: false,
      message:
        "Could not confirm the environment. Refresh your account and try again.",
    },
    { status, headers: { "Cache-Control": "no-store" } },
  );

export async function designateKey(
  req: Request,
  deps: KeysDeps,
  enabled: boolean,
) {
  if (!enabled || !deps.enabled) return refuse(404);
  if (
    req.method !== "PATCH" ||
    req.headers.get("origin") !== new URL(req.url).origin
  )
    return refuse(403);
  if (
    req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return refuse(415);
  const owner = await deps.owner();
  if (!owner) return refuse(401);
  const limited = await deps.limited(owner);
  if (limited) return limited;
  const body = designation.safeParse(await req.json().catch(() => null));
  if (!body.success) return refuse(422);
  try {
    const usage = await deps.send(owner, "GET", "/v1/me/usage");
    if (!usage.ok) return refuse(usage.status === 403 ? 403 : 503);
    if (!canDesignate(await usage.json(), owner)) return refuse(403);
    // The API checks active key ownership and privileged scopes at write time.
    const result = await deps.send(owner, "PATCH", "/v1/me/keys", body.data);
    if (!result.ok)
      return refuse(
        [403, 404, 429].includes(result.status) ? result.status : 503,
      );
    const out = await result.json();
    if (
      out?.key_id !== body.data.key_id ||
      out.environment !== body.data.environment
    )
      return refuse(503);
    return Response.json(
      { ok: true, environment: body.data.environment },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return refuse(503);
  }
}
