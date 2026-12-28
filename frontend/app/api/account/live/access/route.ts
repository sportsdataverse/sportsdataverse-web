import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { liveCap } from "@lib/liveAccess";

export async function POST(req: Request) {
  const respond = (status: number) =>
    new Response(null, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (!signupEnabled() || process.env.SDV_BROADCAST_DELAY !== "1")
    return respond(404);
  if (req.headers.get("sec-fetch-site") !== "same-origin") return respond(403);
  try {
    const owner = (await auth())?.owner;
    if (!owner || (await req.text()) !== owner) return respond(403);
    const usage = await ownerApi({
      method: "GET",
      path: "/v1/me/usage",
      owner,
      signal: req.signal,
    });
    return respond(
      usage.ok && liveCap(await usage.json(), owner) > 0 ? 204 : 403,
    );
  } catch {
    return respond(503);
  }
}
