import { evidenceLimit, evidenceQuery } from "./workspaceEvidence.ts";
import { querySchema, queryString, type Query, type Row } from "./workspaceQuery.ts";
import { quotaHeaders } from "./requestInspector.ts";

export type DraftField = "column" | "value" | "order" | "limit";
type Issues = Partial<Record<DraftField, string>>;
const nameHelp = "Start with a lowercase letter. Use up to 63 lowercase letters, digits or single underscores.";

// Production schemas remain authoritative. Only explain the individual fields
// after rejection, including incomplete filters reported at the object level.
export function planQuery(draft: Query, evidence: boolean) {
  const parsed = (evidence ? evidenceQuery : querySchema).safeParse(draft);
  const issues: Issues = {};
  if (parsed.success) return { query: parsed.data, request: queryString(parsed.data), issues };

  for (const field of ["column", "order"] as const) {
    if (!querySchema.shape[field].safeParse(draft[field]).success) issues[field] = nameHelp;
  }
  if (!draft.column && draft.value.trim()) issues.column = "Choose the column to filter or clear the value.";
  if (draft.column && !draft.value.trim()) issues.value = "Enter a value or clear the filter column.";
  if (draft.value.length > 120) issues.value = "Use at most 120 characters.";
  if (evidence && !draft.order) issues.order = "Choose an order column for evidence.";
  if (evidence && draft.column === "season" && draft.value.trim() &&
      !evidenceQuery.safeParse({ ...draft, limit: 1, order: "season" }).success) {
    issues.value = "Use a four-digit season from 1850 to 2100.";
  }
  const max = evidence ? evidenceLimit : 250;
  if (!Number.isInteger(draft.limit) || draft.limit < 1 || draft.limit > max) {
    issues.limit = `Enter a whole number from 1 to ${max}.`;
  }
  return { query: null, request: null, issues };
}

type Data = { data: Row[]; modified: string | null; countCsv: boolean; answer?: string };
export function isQueryPage(value: unknown, limit: number, evidence: boolean): value is Data {
  if (!value || typeof value !== "object") return false;
  const { data, modified, answer, countCsv } = value as Partial<Data>;
  return Array.isArray(data) && data.length <= limit &&
    data.every(row => row && typeof row === "object" && !Array.isArray(row)) &&
    (modified === null || typeof modified === "string") && typeof countCsv === "boolean" &&
    (evidence ? typeof answer === "string" && !!answer.trim() : answer === undefined);
}

export function recovery(response: Pick<Response, "status" | "headers">) {
  switch (response.status) {
    case 401: return "Your session expired. Sign in again before running another query.";
    case 403: return "Access denied. Check your plan and dataset permissions before trying again.";
    case 429: {
      const seconds = quotaHeaders(response.headers)["retry-after"];
      return seconds && Number(seconds) > 0
        ? `Usage limit reached. Wait at least ${seconds} seconds before trying again.`
        : "Usage limit reached. Check your account for the remaining quota and reset time.";
    }
    case 400:
    case 422: return "Check the column names, supported filters and row limit for this dataset.";
    case 404: return "Dataset unavailable. Browse datasets again to check availability.";
    case 502: return "The service returned an invalid result. Check usage before retrying.";
    default: return "Could not retrieve results. Check your usage before trying again.";
  }
}
