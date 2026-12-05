/**
 * The feedback widget's contract with sdv-db `POST /v1/me/feedback`
 * (sdv-db `customer_feedback_routes.py`: `FeedbackIn`, `MAX_MESSAGE`,
 * `MAX_PAGE`). No next-auth import: test/feedback.test.ts loads this under
 * node --test.
 */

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
  const message = typeof r.message === "string" ? r.message.trim() : "";
  // sdv-db counts characters (Python len), so count code points, not UTF-16 units
  if (!message || [...message].length > MAX_MESSAGE) return `Write a message of 1 to ${MAX_MESSAGE} characters.`;
  if (message.includes("\u0000")) return "The message has a character we can't store.";
  // the page it was sent from: a path on this site, never a query (it may hold a token)
  const page = typeof r.page === "string" && /^\/(?![/\\])[^?#\\\u0000-\u001f]*$/.test(r.page) && r.page.length <= MAX_PAGE ? r.page : undefined;
  return { category, message, ...(page ? { page } : {}) };
}

/** What the visitor is told for an sdv-db status: our own text, never its body. */
export function feedbackError(status: number): { status: number; message: string } {
  switch (status) {
    case 403:
      // an internal (staff) account, or a GitHub member with no self-serve account
      return { status: 403, message: "This account can't send feedback here. Open an issue on GitHub instead." };
    case 422:
      return { status: 422, message: `Write a message of 1 to ${MAX_MESSAGE} characters.` };
    case 429:
      return { status: 429, message: "That's a lot of feedback for one hour. Try again later." };
    default:
      return { status: 503, message: "Feedback can't be sent right now. Try again later." };
  }
}
