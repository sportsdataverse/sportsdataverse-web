// No transport or credentials. Fail with fixed messages, never echo an input.
export const version = "mbb-demo-1";
const rows = Array.from({ length: 6 }, (_, i) => ({
  game_id: 600 - i,
  season: 2025,
  game_date: "2025-03-0" + (i + 1),
  away_display_name: ["Harbor", "Grove", "River"][i % 3],
  home_display_name: ["Summit", "Bay", "Plains"][i % 3],
  away_score: 60 + i,
  home_score: 75 - i,
}));
export function simulateRead(request: unknown, limited = false) {
  if (limited)
    return {
      version,
      status: 429 as const,
      retryAfter: 30,
      message: "Simulated rate limit.",
    };
  const invalid = {
    version,
    status: 400 as const,
    message: "Use season 2024 or 2025, limit 1–5 and offset 0–100.",
  };
  if (!request || typeof request !== "object") return invalid;
  const { season, limit, offset } = request as Record<string, unknown>;
  if (
    typeof season !== "number" ||
    ![2024, 2025].includes(season) ||
    typeof limit !== "number" ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 5 ||
    typeof offset !== "number" ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 100
  )
    return invalid;
  const list = rows.filter((r) => r.season === season);
  return {
    version,
    status: 200 as const,
    data: list.slice(offset, offset + limit),
    next: offset + limit < list.length ? offset + limit : null,
  };
}

export type SandboxDraft = { season: string; limit: string; offset: string };
const whole = (text: string) => /^\d+$/.test(text) ? Number(text) : NaN;

export function sandboxPage(draft: SandboxDraft, limited = false) {
  const season = whole(draft.season);
  const limit = whole(draft.limit);
  const offset = whole(draft.offset);
  const request = { season, limit, offset };
  const result = simulateRead(request);

  // Validate first. A rate-limit exercise must never turn malformed input
  // into a request URL or let it enter a saved example.
  if (result.status !== 200) return { response: result, url: null };
  const url = "/v1/mbb/schedule?" + new URLSearchParams({
    season: String(season), order: "-game_id", limit: String(limit), offset: String(offset),
  });
  if (limited) return { response: simulateRead(request, true), url };

  const total = rows.filter(r => r.season === season).length;
  const last = Math.floor((total - 1) / limit) * limit;
  return {
    response: result,
    url,
    previous: !total || !offset ? null : offset >= total ? last : Math.max(0, offset - limit),
    progress: result.data.length
      ? `Games ${offset + 1}–${offset + result.data.length} of ${total}`
      : total ? "No games at this offset. Go back to the last page." : "No games in this season.",
    scores: result.data.map(r => ({
      Away: r.away_display_name + " " + r.away_score,
      Home: r.home_display_name + " " + r.home_score,
      "Home margin": r.home_score - r.away_score,
      Date: r.game_date,
    })),
  };
}

export function sandboxExport({ url, response }: ReturnType<typeof sandboxPage>) {
  if (!url) return null;
  return JSON.stringify({ synthetic: true, request: { method: "GET", url }, response }, null, 2);
}
