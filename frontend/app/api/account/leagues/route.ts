import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { canRank } from "@lib/statTables";
import { vault, leagueKey } from "@lib/leagueVault";

export async function POST(req: Request) {
  const reply = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret || !signupEnabled() || process.env.SDV_LEAGUE_IMPORT !== "1")
    return reply(null, 404);
  if (
    req.headers.get("sec-fetch-site") !== "same-origin" ||
    req.headers.get("content-type") !== "application/json"
  )
    return reply(null, 403);
  const owner = (await auth())?.owner;
  if (!owner || req.headers.get("x-workspace") !== leagueKey(secret, owner))
    return reply(null, 403);
  try {
    const usage = await ownerApi({
      method: "GET",
      path: "/v1/me/usage",
      owner,
    });
    const grant = usage.ok ? await usage.json() : null;
    if (
      grant?.owner !== owner ||
      grant.metered !== true ||
      !canRank(grant.tier)
    )
      return reply(null, 403);
    const body = await req.text();
    if (body.length > 250000) return reply(null, 413);
    return reply(
      await vault(
        secret,
        owner,
        JSON.parse(body),
        ["pro", "scale", "team", "commercial"].includes(grant.tier),
      ),
    );
  } catch {
    return reply(null, 400);
  }
}
