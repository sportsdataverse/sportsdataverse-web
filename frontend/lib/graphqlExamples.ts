import { z } from "zod";

export const validGraphKey = (key: string) => /^sdv_[A-Za-z0-9_-]{32,128}$/.test(key);

export const examples = {
  playerSeasons: "Player seasons",
  teamSeasons: "Team seasons",
  snapshot: "Live game snapshot",
  subscription: "Live game subscription",
};
export type Example = keyof typeof examples;
export const historical = (kind: Example) => kind === "playerSeasons" || kind === "teamSeasons";
export const columns = {
  playerSeasons: ["season", "playerName", "teamAbbreviation", "games", "passYards", "playerId", "rushYards", "receivingYards", "passTouchdowns"],
  teamSeasons: ["season", "teamName", "conference", "games", "netAdjustedEpa", "teamId", "division", "deservedWins", "epaPerPlayMargin"],
};

const league = z.enum(["NFL", "CFB"]);
const year = z.number().int().min(1869).max(2100);
const search = z.strictObject({
  league, first: z.number().int().min(1).max(100),
  filter: z.strictObject({ season: z.strictObject({ gte: year, lte: year }).refine(s => s.gte <= s.lte) }),
  count: z.boolean(),
});

export function documentFor(kind: Example, fields?: string[], gameId = "GAME_ID") {
  if (!historical(kind)) {
    const operation = kind === "subscription" ? "subscription WatchGame" : "query CheckGame";
    // Connectivity probe only. No assumptions about the payload's sport-specific fields.
    return `${operation}($league: League!) {
  liveGame(league: $league, gameId: "${gameId}") {
    __typename
  }
}`;
  }
  const type = kind === "playerSeasons" ? "PlayerSeason" : "TeamSeason";
  const order = kind === "playerSeasons" ? "PASS_YARDS_DESC" : "NET_ADJUSTED_EPA_DESC";
  return `query ${type}Search($league: League!, $filter: ${type}Filter!, $first: Int!, $count: Boolean!) {
  ${kind}(league: $league, filter: $filter, orderBy: ${order}, first: $first) {
    nodes { ${(fields ?? columns[kind].slice(0, 5)).join(" ")} }
    totalCount @include(if: $count)
  }
}`;
}

export function variablesFor(kind: Example) {
  const season = new Date().getUTCFullYear() - 1;
  return JSON.stringify(historical(kind)
    ? { league: "NFL", filter: { season: { gte: season, lte: season } }, first: 10, count: false }
    : { league: "NFL" }, null, 2);
}

const request = z.strictObject({
  kind: z.enum(["playerSeasons", "teamSeasons", "snapshot", "subscription"]),
  query: z.string().min(1).max(4096),
  variables: z.unknown(),
});
const compact = (text: string) => text.trim().replace(/\s+/g, " ");

// Authorize by reconstructing one of four vetted operations. The submitted document
// is never forwarded. Aliases, fragments, extra selections and batches cannot run.
export function operation(raw: unknown) {
  const parsed = request.safeParse(raw);
  if (!parsed.success) return null;
  const { kind, query, variables } = parsed.data;
  if (historical(kind)) {
    const vars = search.safeParse(variables);
    const fields = /nodes\s*\{([a-zA-Z\s]+)\}/.exec(query)?.[1].trim().split(/\s+/);
    if (!vars.success || !fields || fields.some(f => !columns[kind].includes(f)) ||
        new Set(fields).size !== fields.length) return null;
    const document = documentFor(kind, fields);
    if (compact(document) !== compact(query)) return null;
    const rows = vars.data.first + (vars.data.count ? 1000 : 0);
    return { kind, document, variables: vars.data, fields, units: Math.ceil(rows / 1000) };
  }
  const id = /gameId: "(\d{1,15})"/.exec(query)?.[1];
  const vars = z.strictObject({ league }).safeParse(variables);
  if (!id || !vars.success) return null;
  const document = documentFor(kind, undefined, id);
  if (compact(document) !== compact(query)) return null;
  return { kind, document, variables: vars.data, units: 1 };
}

export type Operation = NonNullable<ReturnType<typeof operation>>;
