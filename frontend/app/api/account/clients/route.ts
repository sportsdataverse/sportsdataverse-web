import { ownerApi, signupEnabled } from "@lib/accountApi";
import { auth } from "@lib/auth";
import { clientDownload } from "@lib/scheduleClients";

export async function GET(request: Request) {
  const reject = (status: number) =>
    new Response(null, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (!signupEnabled() || process.env.SDV_CLIENTS !== "1") return reject(404);
  const owner = (await auth())?.owner;
  if (!owner) return reject(401);
  try {
    const usage = await ownerApi({
      owner,
      method: "GET",
      path: "/v1/me/usage",
    });
    if (!usage.ok) return reject(403);
    return clientDownload(
      new URL(request.url).searchParams.get("language") ?? "",
      await usage.json(),
      owner,
    );
  } catch {
    return reject(503);
  }
}
