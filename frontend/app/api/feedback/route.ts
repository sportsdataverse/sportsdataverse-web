import { auth } from "@lib/auth";
import { ownerApi, signupEnabled } from "@lib/accountApi";
import { feedbackBody, feedbackError } from "@lib/feedback";
import { LIMITS, clientIp, rateLimited } from "@lib/routeLimit";

/**
 * The feedback widget: sdv-db `POST /v1/me/feedback`, for the signed-in owner,
 * through the site proxy (sdv-db#315). Same-origin only (proxy.ts, #146) and
 * throttled per IP and per owner on top of sdv-db's own cap. Off (404) until
 * customer accounts are on.
 */
export async function POST(req: Request) {
  if (!signupEnabled()) return Response.json({ ok: false, message: "Not found." }, { status: 404 });
  const owner = (await auth())?.owner;
  if (!owner) return Response.json({ ok: false, message: "Sign in to send feedback." }, { status: 401 });
  const limited =
    (await rateLimited(`feedbackIp:${clientIp(req)}`, LIMITS.feedbackIp)) ??
    (await rateLimited(`feedback:${owner}`, LIMITS.feedback));
  if (limited) return limited;
  const body = feedbackBody(await req.json().catch(() => null));
  if (typeof body === "string") return Response.json({ ok: false, message: body }, { status: 422 });
  let res: Response;
  try {
    res = await ownerApi({ method: "POST", path: "/v1/me/feedback", owner, body });
  } catch (e) {
    console.warn(`feedback failed: ${(e as Error).message}`);
    res = new Response(null, { status: 503 });
  }
  if (res.status === 201) return Response.json({ ok: true, message: "Thanks. The team reads every one." }, { status: 201 });
  const { status, message } = feedbackError(res.status);
  const wait = res.headers.get("retry-after");
  return Response.json({ ok: false, message }, { status, headers: wait && /^\d+$/.test(wait) ? { "Retry-After": wait } : {} });
}
