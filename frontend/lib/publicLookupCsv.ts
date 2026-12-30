import { datasets, license } from "./publicData.ts";
import { hasScore, lookup, lookupFilters } from "./publicLookup.ts";
import { SITE } from "./metadata.ts";
import { csv } from "./workspaceQuery.ts";

const sources = datasets.find(d => d.slug === "nba-schedule")!.releases;

// Bounded by the bundled public schedule. Never write user-entered search
// strings, credentials or host headers into downloaded files.
export function gameExport(search: URLSearchParams) {
  const params = lookupFilters(search);
  const games = lookup(params).filter(r => r.kind === "Game");
  if (!games.length) return null;
  return csv(games.map(r => {
    const scores = hasScore(r.scores) ? r.scores : null;
    return {
      season: r.season, game_date: r.date, away_display_name: r.teams[0], home_display_name: r.teams[1],
      away_score: scores?.[0], home_score: scores?.[1],
      record: SITE + "/data/lookup?record=" + r.ref + "#record",
      source: sources.find(s => s.year === r.season)?.url, attribution: "ESPN via SportsDataverse", license,
    };
  }));
}
