import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { evidenceAccess } from "@lib/workspaceEvidence";

export async function POST(request: Request) {
  const reply = (status: number) =>
    new Response(null, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (!signupEnabled() || process.env.SDV_NOTEBOOKS !== "1") return reply(404);
  if (request.headers.get("sec-fetch-site") !== "same-origin")
    return reply(403);
  const owner = (await auth())?.owner;
  if (!owner || (await request.text()) !== owner) return reply(403);
  try {
    const usage = await ownerApi({
      owner,
      method: "GET",
      path: "/v1/me/usage",
    });
    return reply(
      usage.ok && evidenceAccess(await usage.json(), owner) === "available"
        ? 204
        : 403,
    );
  } catch {
    return reply(503);
  }
}
