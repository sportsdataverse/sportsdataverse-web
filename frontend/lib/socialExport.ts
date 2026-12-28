import sharp from "sharp";
import { canRank } from "./statTables.ts";
import { social, graphic } from "./socialGraphic.ts";
import type { WorkspaceDeps } from "./workspace.ts";
export async function socialPost(req: Request, deps: WorkspaceDeps) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const fail = (status: number) => new Response(null, { status, headers });
  if (!deps.enabled) return fail(404);
  if (
    req.headers.get("sec-fetch-site") !== "same-origin" ||
    req.headers.get("content-type") !== "application/json"
  )
    return fail(403);
  const owner = await deps.owner();
  if (!owner) return fail(401);
  if (Number(req.headers.get("content-length")) > 4096) return fail(413);
  const raw = await req.text();
  if (raw.length > 4096) return fail(413);
  const usage = await deps
    .send({ method: "GET", path: "/v1/me/usage", owner })
    .catch(() => null);
  const account = usage?.ok ? await usage.json().catch(() => null) : null;
  if (
    account?.owner !== owner ||
    account.metered !== true ||
    !canRank(account.tier)
  )
    return fail(403);
  try {
    const input = social.parse(JSON.parse(raw));
    const { svg } = graphic(input);
    const bytes = await sharp(Buffer.from(svg)).png().toBuffer();
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...headers,
        "Content-Type": "image/png",
        "Content-Disposition": 'attachment; filename="sdv-social.png"',
      },
    });
  } catch {
    return fail(400);
  }
}
