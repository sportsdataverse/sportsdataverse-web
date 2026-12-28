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
      status: 429,
      retryAfter: 30,
      message: "Simulated rate limit.",
    };
  const invalid = {
    version,
    status: 400,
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
    status: 200,
    data: list.slice(offset, offset + limit),
    next: offset + limit < list.length ? offset + limit : null,
  };
}
