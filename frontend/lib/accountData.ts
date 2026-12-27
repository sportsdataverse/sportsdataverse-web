import { detailError, type KeysDeps, type OwnerSend } from "./accountKeys.ts";
import { SIGN_IN_AGAIN, notProved } from "./addressProof.ts";

const json = (status: number, body: Record<string, unknown>) => Response.json(body, { status });
const TRY_LATER = "This can't be done right now. Try again later.";
/** A delete with no answer: it may have gone through. The page's next try (after_no_answer) finds out. */
export const LOST_ANSWER = "No answer came back, so the account may already be deleted. Press Delete again to find out. If you are asked to sign in instead, it was deleted, and signing in again starts a new account.";
const BAD_NAME = "Use a name of up to 64 characters, with no control or invisible characters.";

/** sdv-db's `GET /v1/me/profile`, as `/account` shows it. */
export type Profile = { email: string | null; display_name: string | null; has_password: boolean };

/** The owner's profile, or null when sdv-db can't say (the page then shows no profile panel). */
export async function loadProfile(send: OwnerSend): Promise<Profile | null> {
  try {
    const res = await send("GET", "/v1/me/profile");
    if (!res.ok) return null;
    const p = (await res.json()) as Partial<Profile>;
    return typeof p.has_password === "boolean" ? { email: p.email ?? null, display_name: p.display_name ?? null, has_password: p.has_password } : null;
  } catch {
    return null;
  }
}

/** The gates every handler here shares: on, signed in, an email owner. A Response to return, or the owner. */
async function gate(deps: KeysDeps): Promise<Response | string> {
  if (!deps.enabled) return json(404, { ok: false, message: "Not found." });
  const owner = await deps.owner();
  if (!owner) return json(401, { ok: false, message: "Sign in again to continue." });
  // a GitHub account can't be exported or deleted here (sdv-db refuses its deletion too)
  if (!owner.startsWith("email:")) return json(404, { ok: false, message: "Not found." });
  return owner;
}

/** sdv-db's refusal as our own text: a stale address proof, 429 with its wait, or "try later". */
async function refused(res: Response, own: (error: unknown) => Response | null): Promise<Response> {
  const error = await detailError(res);
  if (notProved(res.status, error)) return json(401, { ok: false, message: SIGN_IN_AGAIN });
  const mine = own(error);
  if (mine) return mine;
  if (res.status === 429) {
    const wait = res.headers.get("retry-after");
    return Response.json({ ok: false, message: "Too many tries. Try again later." }, { status: 429, headers: wait && /^\d+$/.test(wait) ? { "Retry-After": wait } : {} });
  }
  return json(503, { ok: false, message: TRY_LATER });
}

async function body(req: Request): Promise<Record<string, unknown> | null> {
  const parsed: unknown = await req.json().catch(() => null);
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
}

/** `POST /api/account/profile` `{display_name}`: sets or clears (blank) the display name. */
export async function profilePost(req: Request, deps: KeysDeps): Promise<Response> {
  const owner = await gate(deps);
  if (typeof owner !== "string") return owner;
  const b = await body(req);
  if (!b) return json(400, { ok: false, message: "Bad request." });
  const name = b.display_name ?? null;
  if (name !== null && (typeof name !== "string" || name.length > 256)) return json(422, { ok: false, message: BAD_NAME });
  // only a try that reaches sdv-db spends the budget
  const slow = await deps.limited(owner);
  if (slow) return slow;
  let res: Response;
  try {
    res = await deps.send(owner, "POST", "/v1/me/profile", { display_name: name });
  } catch (e) {
    console.warn(`account profile failed: ${(e as Error).message}`);
    return json(503, { ok: false, message: TRY_LATER });
  }
  if (res.ok) {
    const out = (await res.json().catch(() => null)) as { display_name?: unknown } | null;
    return json(200, { ok: true, display_name: typeof out?.display_name === "string" ? out.display_name : null });
  }
  return refused(res, () => (res.status === 422 ? json(422, { ok: false, message: BAD_NAME }) : null));
}

/** `GET /api/account/export`: the owner's data from sdv-db, as a JSON download. */
export async function exportGet(deps: KeysDeps): Promise<Response> {
  const owner = await gate(deps);
  if (typeof owner !== "string") return owner;
  const slow = await deps.limited(owner);
  if (slow) return slow;
  let res: Response;
  try {
    res = await deps.send(owner, "GET", "/v1/me/export");
  } catch (e) {
    console.warn(`account export failed: ${(e as Error).message}`);
    return json(503, { ok: false, message: TRY_LATER });
  }
  if (!res.ok) return refused(res, () => null);
  // sdv-db's text as it came (a re-serialised copy could round big numbers); only checked to be one JSON object
  const text = await res.text().catch(() => "");
  let data: unknown = null;
  try {
    data = JSON.parse(text);
  } catch {
    /* not JSON: refused below */
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return json(503, { ok: false, message: TRY_LATER });
  return new Response(text, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="sportsdataverse-account.json"',
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * `POST /api/account/delete` `{confirm_email}`: deletes the account for good.
 * sdv-db cancels the subscription at once, revokes every key and anonymises the
 * account; the typed address must be the account's. The page signs out after.
 */
export async function deletePost(req: Request, deps: KeysDeps, clearActivity?: (owner: string) => void): Promise<Response> {
  const owner = await gate(deps);
  if (typeof owner !== "string") return owner;
  const b = await body(req);
  const typed = typeof b?.confirm_email === "string" ? b.confirm_email.trim().toLowerCase() : "";
  // checked here too, so a slip never reaches sdv-db
  if (typed !== owner.slice("email:".length)) return json(422, { ok: false, message: "Type your account's email address exactly to confirm." });
  // a slip costs nothing: only a try that reaches sdv-db spends the budget
  const slow = await deps.limited(owner);
  if (slow) return slow;
  let res: Response;
  try {
    res = await deps.send(owner, "POST", "/v1/me/delete", { confirm_email: typed });
  } catch (e) {
    // no answer: the deletion may have happened; the page says so rather than "try again"
    console.warn(`account delete failed: ${(e as Error).message}`);
    return json(503, { ok: false, lost: true, message: LOST_ANSWER });
  }
  if (res.ok) {
    clearActivity?.(owner);
    return json(200, { ok: true });
  }
  return refused(res, (error) => {
    if (error === "confirm_mismatch") return json(422, { ok: false, message: "Type your account's email address exactly to confirm." });
    if (error === "no_self_serve_account") {
      // only a retry after an answer that never came back: the account is gone, which was asked.
      // Otherwise it never was one this page can delete (an internal account, say).
      if (b?.after_no_answer === true) clearActivity?.(owner);
      return b?.after_no_answer === true
        ? json(200, { ok: true })
        : json(403, { ok: false, message: `This account can't be deleted here. Write to us instead.` });
    }
    return null;
  });
}
