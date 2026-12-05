/**
 * The feedback widget's contract with sdv-db `POST /v1/me/feedback`
 * (sdv-db `customer_feedback_routes.py`: `FeedbackIn`, `MAX_MESSAGE`,
 * `MAX_PAGE`). No next-auth import: test/feedback.test.ts loads this under
 * node --test.
 */

import { SIGN_IN_AGAIN, notProved } from "./addressProof.ts";

export const FEEDBACK_CATEGORIES = [
  { value: "bug", label: "Something is broken" },
  { value: "data", label: "A data problem" },
  { value: "feature", label: "A feature request" },
  { value: "billing", label: "Billing or my plan" },
  { value: "docs", label: "The docs" },
  { value: "other", label: "Something else" },
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]["value"];

export const MAX_MESSAGE = 4000;
export const MAX_PAGE = 500;

export type FeedbackIn = { category: FeedbackCategory; message: string; page?: string };

/** The body sdv-db accepts, or what is wrong with it (our text). */
export function feedbackBody(raw: unknown): FeedbackIn | string {
  const r = (raw ?? {}) as Record<string, unknown>;
  const category = FEEDBACK_CATEGORIES.find((c) => c.value === r.category)?.value;
  if (!category) return "Choose what the feedback is about.";
  // Python's strip (sdv-db) also drops \x1c-\x1f and \x85, which JS trim keeps
  const message = typeof r.message === "string" ? r.message.replace(/^[\s\x1c-\x1f\x85]+|[\s\x1c-\x1f\x85]+$/g, "") : "";
  // sdv-db counts characters (Python len), so count code points, not UTF-16 units
  if (!message || [...message].length > MAX_MESSAGE) return `Write a message of 1 to ${MAX_MESSAGE} characters.`;
  // NUL and lone surrogates: Postgres refuses both
  if (/\u0000|\p{Cs}/u.test(message)) return "The message has a character we can't store.";
  // the page it was sent from: a path on this site, never a query (it may hold a token)
  const page = typeof r.page === "string" && /^\/(?![/\\])[^?#\\\u0000-\u001f]*$/.test(r.page) && r.page.length <= MAX_PAGE ? r.page : undefined;
  return { category, message, ...(page ? { page } : {}) };
}

/**
 * What the visitor is told for an sdv-db status: our own text, never its body.
 * `error` is sdv-db's `detail.error`, when it sent one. Anything that isn't the
 * visitor's to fix (a 422 on a body we already checked, a proxy that is off) is
 * a 503: try later.
 */
export function feedbackError(status: number, error?: unknown): { status: number; message: string } {
  if (status === 403 && error === "no_self_serve_account") {
    // an internal (staff) account, or a GitHub member with no self-serve account
    return { status: 403, message: "This account can't send feedback here. Open an issue on GitHub instead." };
  }
  if (notProved(status, error)) return { status: 401, message: SIGN_IN_AGAIN };
  if (status === 429) return { status: 429, message: "Too much at once. Try again later." };
  return { status: 503, message: "Feedback can't be sent right now. Try again later." };
}

export type FeedbackDeps = {
  /** `signupEnabled()` */
  enabled: boolean;
  /** The signed-in owner, if any. */
  owner: () => Promise<string | undefined>;
  /** A 429 to return, or null: the per-IP and per-owner limits. */
  limited: (owner: string) => Promise<Response | null>;
  /** sdv-db `POST /v1/me/feedback` for the owner (ownerApi). */
  send: (owner: string, body: FeedbackIn) => Promise<Response>;
};

/** The `/api/feedback` handler, its dependencies passed in so node --test can drive it. */
export async function feedbackPost(req: Request, deps: FeedbackDeps): Promise<Response> {
  if (!deps.enabled) return Response.json({ ok: false, message: "Not found." }, { status: 404 });
  const owner = await deps.owner();
  if (!owner) return Response.json({ ok: false, message: "Sign in to send feedback." }, { status: 401 });
  const limited = await deps.limited(owner);
  if (limited) return limited;
  const body = feedbackBody(await req.json().catch(() => null));
  if (typeof body === "string") return Response.json({ ok: false, message: body }, { status: 422 });
  let res: Response;
  try {
    res = await deps.send(owner, body);
  } catch (e) {
    console.warn(`feedback failed: ${(e as Error).message}`);
    res = new Response(null, { status: 503 });
  }
  if (res.status === 201) return Response.json({ ok: true, message: "Thanks. The team reads every one." }, { status: 201 });
  const detail = res.status === 403 ? ((await res.json().catch(() => null)) as { detail?: { error?: unknown } } | null)?.detail : undefined;
  const { status, message } = feedbackError(res.status, detail?.error);
  const wait = res.headers.get("retry-after");
  return Response.json({ ok: false, message }, { status, headers: status === 429 && wait && /^\d+$/.test(wait) ? { "Retry-After": wait } : {} });
}
