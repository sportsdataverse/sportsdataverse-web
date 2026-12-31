import { benchmarks, type Choices } from "./teamBenchmarks.ts";
import { sqlTeams } from "./sqlTeams.ts";
import { csv } from "./workspaceQuery.ts";
import { license } from "./publicData.ts";
import { SITE } from "./metadata.ts";

const profiles = [
  ["balanced", "All-around", ["avgPoints","avgRebounds","avgAssists","avgTurnovers","fieldGoalPct","threePointPct"]],
  ["scoring", "Scoring", ["avgPoints","fieldGoalPct","threePointPct"]],
  ["passing", "Ball movement", ["avgAssists","avgTurnovers","assistTurnoverRatio"]],
] as const;
export const similarityProfiles = profiles.map(([id,label]) => ({id,label}));

function distanceScore(parts: { gap: number }[], method: string) {
  const average = parts.reduce((sum,p) => sum + (method === "rms" ? p.gap ** 2 : Math.abs(p.gap)),0) / parts.length;
  return method === "rms" ? Math.sqrt(average) : average;
}

// Normalize over every eligible team in that year, before filtering the candidate list.
function population(report: NonNullable<ReturnType<typeof benchmarks>>) {
  const mean = report.rows.reduce((sum,r) => sum + r.value, 0) / report.rows.length;
  const sd = Math.sqrt(report.rows.reduce((sum,r) => sum + (r.value - mean) ** 2, 0) / report.rows.length);
  return new Map(report.rows.map(r => [r.code, { raw:r.value, z:sd ? (r.value - mean) / sd : 0 }]));
}

export function similarTeams({ season = "2025", compare = season, team, min, profile = "balanced",
  distance = "rms", own = "exclude", match }: Choices) {
  const group = profiles.find(([id]) => profile === id);
  const anchor = benchmarks({season,team,min});
  const candidates = benchmarks({season:compare,team,min});
  if (!group || !anchor || !candidates || (distance !== "rms" && distance !== "mean")
      || (own !== "include" && own !== "exclude")
      || (match !== undefined && !sqlTeams.some(t => t.code === match))) return null;

  const { focus, year, selected } = anchor;
  const fields = group[2].map(metric => {
    const first = benchmarks({season,team,min,metric})!;
    const other = benchmarks({season:compare,team,min,metric})!;
    return { metric, label:first.label, digits:first.digits, origin:population(first).get(focus.code),
      targets:population(other) };
  });
  const ordered = !selected ? [] : candidates.rows
    .filter(r => r.code !== focus.code || (own === "include" && candidates.year !== year))
    .map(r => {
      const parts = fields.map(f => {
        const start = f.origin!, end = f.targets.get(r.code)!;
        const gap = end.z - start.z;
        return { metric:f.metric, label:f.label, digits:f.digits, start, end, gap };
      });
      return { code:r.code, games:r.games, parts, score:distanceScore(parts, distance) };
    }).sort((a,b) => a.score - b.score || a.code.localeCompare(b.code));
  const rows = ordered.map(r => ({ ...r, rank:1 + ordered.findIndex(t => t.score === r.score) }));
  const detail = match === undefined ? rows[0] : rows.find(r => r.code === match);
  if (match !== undefined && !detail) return null;

  const link = (changes: Partial<{team:string;season:string;compare:string;match:string;min:string;distance:string}> = {}) =>
    "/data/similar?" + new URLSearchParams({ season:String(year), team:focus.code, compare:String(candidates.year),
      min:anchor.min, profile:group[0], distance, own, ...changes });
  return { anchor, candidates, rows, detail, profile:group[0], label:group[1], distance, own, link };
}

export function matchStability({ rows, detail, distance }: NonNullable<ReturnType<typeof similarTeams>>) {
  if (!detail) return [];
  return detail.parts.map(({ metric, label }) => {
    const scores = rows.map(r => ({
      code: r.code, original: r.rank,
      score: distanceScore(r.parts.filter(p => p.metric !== metric), distance),
    }));
    const lowest = Math.min(...scores.map(r => r.score));
    const leaders = scores.filter(r => r.score === lowest).map(r => r.code);
    const score = scores.find(r => r.code === detail.code)!.score;
    const rank = (value: number) => 1 + scores.filter(r => r.score < value).length;
    const stayed = scores.filter(r => r.original <= 5 && rank(r.score) <= 5).length;
    return { metric, label, score, rank: rank(score), leaders, lowest, stayed };
  });
}

export function similarityDownload(query: URLSearchParams) {
  const options: Choices = {};
  for (const key of ["season","team","compare","min","profile","distance","own","match"]) {
    if (query.getAll(key).length > 1) return null;
    options[key] = query.get(key) ?? undefined;
  }
  const report = similarTeams(options);
  if (!report?.detail) return null;
  const { anchor, candidates, rows, distance, profile, own, link, detail } = report;
  if (query.has("detail")) {
    if (query.getAll("detail").length !== 1 || query.get("detail") !== "stability") return null;
    const data = csv(matchStability(report).map(s => ({
      reference: anchor.focus.code, season: anchor.year, search_season: candidates.year, match: detail.code,
      profile, method: distance, minimum_games: Number(anchor.min), same_team: own, candidates: rows.length,
      original_rank: detail.rank, original_distance: detail.score, omitted: s.metric,
      revised_rank: s.rank, revised_distance: s.score, closest: s.leaders.join(" "), closest_distance: s.lowest,
      original_top_five: rows.filter(r => r.rank <= 5).length, still_top_five: s.stayed,
      report: SITE + link({ match: detail.code }) + "#stability", reference_source: anchor.source.url,
      reference_sha256: anchor.source.digest, source: candidates.source.url, sha256: candidates.source.digest,
      attribution: "ESPN via SportsDataverse", license,
    })));
    return { data, name: "nba-match-stability.csv" };
  }
  const data = csv(rows.map(r => ({
    rank:r.rank, team:r.code, season:candidates.year, games:r.games, distance:r.score, method:distance, profile,
    reference:anchor.focus.code, reference_season:anchor.year, reference_games:anchor.selected!.games,
    minimum_games:Number(anchor.min), same_team:own,
    ...Object.fromEntries(r.parts.flatMap(p => [
      [p.metric + "_reference", p.start.raw], [p.metric + "_reference_z", p.start.z],
      [p.metric, p.end.raw], [p.metric + "_z", p.end.z], [p.metric + "_gap", p.gap],
    ])),
    report:SITE + link({match:detail.code}), reference_source:anchor.source.url,
    reference_sha256:anchor.source.digest, source:candidates.source.url, sha256:candidates.source.digest,
    attribution:"ESPN via SportsDataverse", license,
  })));
  return { data, name:["nba",anchor.focus.code,anchor.year,"matches",candidates.year,profile,distance].join("-") + ".csv" };
}
