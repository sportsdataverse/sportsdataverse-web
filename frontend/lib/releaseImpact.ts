import { SITE } from "./metadata.ts";
import { releaseLinks } from "./qualityView.ts";
import type { Trace } from "./releaseLineage.ts";

export function releaseImpact(trace: Trace) {
  const { slug, year, artifacts } = trace;
  const season = "?season=" + year;
  const views: { label: string; url: string | null; via: string[]; missing: string[] }[] = [];
  function add(label: string, path: string, ...via: string[]) {
    const missing = via.filter(name => !artifacts.some(a => a.name === name && !a.reason));
    views.push({ label, via, missing, url: !trace.sourceMatches || missing.length ? null : SITE + path });
  }
  add("Field availability", releaseLinks({ slug, year }).coverage, "publicCoverage");
  add("Field trends", "/data/availability/trends" + season + "&dataset=" + slug, "publicCoverage", "publicNumbers");
  if (slug === "nba-team-stats") {
    add("Team benchmarks", "/data/benchmarks" + season, "teamBenchmarks");
    add("Metric relationships", "/data/relationships" + season, "teamBenchmarks");
  } else if (slug === "nba-schedule") {
    add("Completed games", "/data/lookup" + season + "&league=NBA&kind=Game", "publicLookup");
    add("Standings by date", "/data/standings" + season, "publicLookup");
    add("Paired score example", "/data/relationships" + season + "#uncertainty", "publicLookup");
  } else if (slug === "nba-rosters" || slug === "mbb-rosters") {
    const league = slug === "nba-rosters" ? "NBA" : "MBB";
    add("Player listings", "/data/lookup" + season + "&league=" + league + "&kind=Player", "publicLookup");
    add("Roster continuity", "/data/rosters?league=" + league + "#continuity", "publicLookup", "rosterListings");
  }
  const verified = views.filter(v => v.url).length;
  return { ...trace, views, verified, unverified: views.length - verified,
    scope: "Reviewed public uses of this source only. Views may include other releases. Recheck dependencies when a file changes." };
}
