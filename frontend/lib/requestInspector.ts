import { leagueNames, querySchema, type Query } from "./workspaceQuery.ts";

export function quotaHeaders(headers: Headers) {
  const safe: Record<string, string> = {};
  for (const key of [
    "x-quota-remaining",
    "x-quota-limit",
    "retry-after",
    "x-ratelimit-remaining",
  ]) {
    const value = headers.get(key);
    if (value && /^\d{1,12}$/.test(value)) safe[key] = value;
  }
  return safe;
}

// Construct diagnostics from an allowlist. No URLs, filter text, arbitrary field
// names, string values, identifiers or raw server errors enter browser history.
export function diagnostic(
  query: Query,
  response: Pick<Response, "headers" | "status">,
  body: unknown,
  elapsed: number,
) {
  const safe = querySchema.parse(query);
  const rows =
    typeof body === "object" &&
    body &&
    "data" in body &&
    Array.isArray(body.data)
      ? body.data
      : [];
  return {
    method: "POST",
    route: "/api/account/workspace",
    league: leagueNames.find((l) => l === safe.league),
    limit: safe.limit,
    filter: safe.column ? safe.operator : null,
    descending: safe.descending,
    status: response.status,
    durationMs: Math.max(0, Math.round(elapsed)),
    quota: quotaHeaders(response.headers),
    rowCount: rows.length,
    preview: rows.slice(0, 3).map((row) =>
      Object.values(row ?? {})
        .slice(0, 8)
        .map((value) =>
          value === null
            ? "null"
            : Array.isArray(value)
              ? "list"
              : typeof value,
        ),
    ),
  };
}
export type Diagnostic = ReturnType<typeof diagnostic>;
