import { passwordProblem } from "./accountApi.ts";
import { detailError, type KeysDeps } from "./accountKeys.ts";
import { SIGN_IN_AGAIN, notProved } from "./addressProof.ts";

const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status });
const TRY_LATER = "This can't be changed right now. Try again later.";
const WRONG = "That isn't your current password.";
const UNSURE = "No answer came back, so the change may have gone through. Wait a minute, then reload the page.";

/**
 * `POST /api/account/password` (`{current_password, new_password}`) and
 * `POST /api/account/sessions/revoke` (no body). Both end every session of the
 * account, the asking one included: sdv-db moves its session version and the
 * jwt callback drops any session stamped with an older one. Our own text, never sdv-db's.
 */
export async function securityPost(req: Request, action: "password" | "revoke", deps: KeysDeps): Promise<Response> {
  if (!deps.enabled) return json(404, { ok: false, message: "Not found." });
  const owner = await deps.owner();
  if (!owner) return json(401, { ok: false, message: "Sign in again to change this." });
  // a GitHub session is not versioned: "signed out everywhere" would be a false promise
  if (!owner.startsWith("email:")) return json(404, { ok: false, message: "Not found." });
  const limited = await deps.limited(owner);
  if (limited) return limited;
  let res: Response;
  try {
    if (action === "password") {
      const parsed: unknown = await req.json().catch(() => null);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json(400, { ok: false, message: "Bad request." });
      const { current_password: current, new_password: next } = parsed as Record<string, unknown>;
      if (typeof current !== "string" || !current) return json(422, { ok: false, message: "Enter your current password." });
      if (current.length > 1024) return json(403, { ok: false, message: WRONG }); // login's cap: never hashed
      const problem = passwordProblem(next);
      if (problem) return json(422, { ok: false, message: problem });
      res = await deps.send(owner, "POST", "/v1/me/password", { current_password: current, new_password: next });
    } else {
      res = await deps.send(owner, "POST", "/v1/me/sessions/revoke");
    }
  } catch (e) {
    // no answer (lost, or past the timeout): the change may have landed, so don't invite a retry
    console.warn(`account ${action} failed: ${(e as Error).message}`);
    return json(503, { ok: false, message: UNSURE });
  }
  if (res.ok) return json(200, { ok: true });
  const error = res.status === 403 || res.status === 409 ? await detailError(res) : undefined;
  if (notProved(res.status, error)) return json(401, { ok: false, message: SIGN_IN_AGAIN });
  if (action === "password") {
    if (error === "wrong_password") return json(403, { ok: false, message: WRONG });
    if (error === "no_password")
      return json(409, { ok: false, message: "This account has no password: it signs in with Google or a link by email." });
    if (error === "password_changed") return json(409, { ok: false, message: "Your password changed meanwhile. Sign in again." });
    if (res.status === 422) return json(422, { ok: false, message: "Use a password of 12 to 256 characters." });
  }
  if (res.status === 429) {
    const wait = res.headers.get("retry-after");
    return Response.json(
      { ok: false, message: "Too many tries. Try again later." },
      { status: 429, headers: wait && /^\d+$/.test(wait) ? { "Retry-After": wait } : {} }
    );
  }
  return json(503, { ok: false, message: TRY_LATER });
}
