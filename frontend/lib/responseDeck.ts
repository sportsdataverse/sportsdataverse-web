export type SimResponse = {
  status: number;
  ms: number;
  delayMs?: number;
  resumeAtMs?: number;
  stop: boolean;
  explanation: string;
  ids?: number[];
  cursor?: string;
};
export type Scenario = { label: string; steps: SimResponse[] };

export const clock = "Thu, 01 Jan 2026 12:00:00 GMT";
const recovery = "Thu, 01 Jan 2026 12:00:08 GMT";

export function retryDelay(header: string) {
  if (/^\d+$/.test(header)) return { delayMs: Number(header) * 1000 };
  const at = Date.parse(header);
  if (!Number.isFinite(at) || new Date(at).toUTCString() !== header) throw new Error("Invalid Retry-After date.");
  return { resumeAtMs: Math.max(0, at - Date.parse(clock)) };
}

export function pageResult(raw: string): SimResponse {
  try {
    const page = JSON.parse(raw);
    if (Array.isArray(page?.ids) && page.ids.every(Number.isSafeInteger) &&
        (page.next === null || (typeof page.next === "string" && page.next.trim()))) {
      return { status: 200, ms: 90, ids: page.ids, cursor: page.next ?? undefined, stop: !page.next,
        explanation: page.ids.length ? "Validated " + page.ids.length + " records." : "Season exists. No records matched." };
    }
  } catch { /* A truncated body cannot advance the cursor. */ }
  return { status: 200, ms: 75, stop: false, explanation: "Malformed page. Discard the body and keep the confirmed cursor." };
}

const first = pageResult('{"ids":[1,2],"next":"page-2"}');
const last = pageResult('{"ids":[2,3],"next":null}');
function failure(status: number, explanation: string, ms: number): SimResponse {
  return { status, explanation, ms, stop: true };
}

function wait(status: number, header: string): SimResponse {
  return { status, ms: 200, stop: false, ...retryDelay(header),
    explanation: (status === 503 ? "Maintenance" : "Rate limit") + " · Retry-After " + header +
      (/^\d+$/.test(header) ? " seconds" : "") };
}

export const scenarios: Scenario[] = [
  { label: "Network loss and replay", steps: [first, { status: 0, ms: 800, stop: false,
    explanation: "Connection lost. Keep page-2 and expect a repeated record." }, last] },
  { label: "Missing credential", steps: [failure(401, "Stop. Supply a valid credential through your API client.", 35)] },
  { label: "Permission denied", steps: [failure(403, "Stop. This live request requires live feed permission.", 40)] },
  { label: "Unknown season", steps: [failure(404, "Stop. The requested season does not exist. Check the season list.", 60)] },
  { label: "No matches", steps: [pageResult('{"ids":[],"next":null}')] },
  { label: "Invalid season", steps: [failure(422, "Stop. Replace season=fall with a four-digit year.", 55)] },
  { label: "Rate limit in seconds", steps: [wait(429, "3"), last] },
  { label: "Rate limit by date", steps: [wait(429, recovery), last] },
  { label: "Maintenance", steps: [wait(503, recovery), last] },
  { label: "Truncated page", steps: [first, pageResult('{"ids":[3],"next":'), last] },
];
