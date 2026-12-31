import { scaleLimits } from "./planCatalog.ts";

export type HistoricalRead = {
  root: "teamSeasons" | "playerSeasons";
  first: number;
  count: boolean;
  season: number;
};

// Fixed one-season projection only. See graphql_cost.py at a840507.
// A totalCount reserves a further 1,000 rows, not another HTTP request.
export function estimateHistorical({ first, count }: HistoricalRead) {
  const rows = first + (count ? 1000 : 0);
  const units = Math.ceil(rows / 1000);
  return { rows, units, requests: Math.floor(scaleLimits.monthlyCalls / units) };
}

export const expectedAccess = [
  { plan: "Developer", historical: false, live: false },
  { plan: "Scale", historical: true, live: false },
  { plan: "Live", historical: true, live: true },
];

export const sampleCursor = "sample-page-2";

export function samplePage({ root, season, first: readFirst }: HistoricalRead, after: string | null) {
  if (after !== null && after !== sampleCursor) throw new Error("Unknown sample cursor");
  const player = root === "playerSeasons";
  const name = (after ? "Second " : "Sample ") + (player ? "player" : "team");
  const key = player ? "playerName" : "teamName";
  const rest = { season, [player ? "player_name" : "pos_team"]: name, [player ? "games" : "valid_games"]: after ? 8 : null };
  const node = { season, [key]: name, games: after ? 8 : null };
  return {
    node, rest,
    errors: after ? [] : [{ path: [root, "nodes", 0, "games"], message: "Games unavailable in this example" }],
    cursor: after || readFirst > 1 ? null : sampleCursor,
  };
}
