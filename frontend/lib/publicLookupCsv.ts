import { datasets, license } from "./publicData.ts";
import { hasScore, lookup, lookupFilters, teamReport } from "./publicLookup.ts";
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

export function summaryExport(search: URLSearchParams) {
  const params = lookupFilters(search);
  const report = teamReport(lookup(params), params);
  if (!report?.windows.length) return null;
  const { form, result, streak, biggestWin, biggestLoss } = report;
  // Only a canonical opponent and validated side/result can yield matching games.
  // Never echo free-text filters, even as part of a link.
  return csv(report.windows.map(({ label, totals, margin, years, from, through }) => {
    const all = label === "All";
    return {
      team: totals.name, sample: label, from, through, games: totals.games, wins: totals.wins,
      losses: totals.losses, ties: totals.ties, points_for: totals.scored, points_against: totals.allowed,
      average_margin: margin, last_five_oldest_first: all ? form.join(" ") : null,
      streak_result: all ? result : null, streak_games: all ? streak : null,
      biggest_win: all ? biggestWin?.margin : null, biggest_loss: all ? biggestLoss?.margin : null,
      opponent_filter: params.get("opponent") || null, designation_filter: params.get("side") || null,
      result_filter: params.get("result") || null, close_games_only: params.has("close"),
      name_filter_applied: params.has("q"),
      source: sources.filter(s => years.includes(s.year)).map(s => s.url).join(" "),
      attribution: "ESPN via SportsDataverse", license,
    };
  }));
}

export function lookupDownload(data: string | null, name: "games" | "summary") {
  if (!data) return new Response(name === "games" ? "No games match these filters." : "No matching team scores.", { status: 404 });
  return new Response(data, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sdv-nba-' + name + '.csv"',
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}
