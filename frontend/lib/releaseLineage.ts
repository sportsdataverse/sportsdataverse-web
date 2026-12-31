import { createHash } from "node:crypto";
import proof from "../content/releaseLineage.json" with { type: "json" };
import publicNumbers from "../content/publicNumbers.json" with { type: "json" };
import publicCoverage from "../content/publicCoverage.json" with { type: "json" };
import publicLookup from "../content/publicLookup.json" with { type: "json" };
import rosterListings from "../content/rosterListings.json" with { type: "json" };
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { editionId, editions, historyFor, type Edition } from "./releaseHistory.ts";
import { releases } from "./publicQuality.ts";
import { releaseLinks } from "./qualityView.ts";
import { license } from "./publicData.ts";
import { SITE } from "./metadata.ts";

// A production bundle may reserialize decimals differently. Read the reviewed
// file directly so the verifier uses the same JSON parser as check-lineage.py.
function benchmarkRows(): { year: number }[] {
  try {
    const rows = JSON.parse(readFileSync(join(process.cwd(), "content/teamBenchmarks.json"), "utf8"));
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}
const teamBenchmarks = benchmarkRows();
const snapshots = { publicCoverage, publicNumbers, publicLookup, rosterListings, teamBenchmarks };
type Artifact = keyof typeof snapshots;
const digests = new Map(Object.entries(snapshots).map(([k, v]) =>
  [k, createHash("sha256").update(JSON.stringify(v)).digest("hex")]));
const builds: Record<Artifact, string> = {
  publicNumbers: "public-coverage.py", publicCoverage: "public-coverage.py", publicLookup: "public-lookup.py",
  rosterListings: "roster-listings.py", teamBenchmarks: "build_benchmarks.py",
};
const coverage: Record<string, { rows: number; populated: Record<string, number> }> = publicCoverage;
const pinned: Record<string, string> = proof.sources;

// The roster supplement is indexed by lookup spelling, not by raw CSV offset.
const listings = new Map<string, { names: number; entries: number }>();
let offset = 0;
for (const [league, year, , names] of publicLookup.rosters as [string, number, string, string[]][]) {
  const key = league + "." + year;
  const count = listings.get(key) ?? { names: 0, entries: 0 };
  count.names += names.length;
  for (let i = 0; i < names.length; i++) count.entries += rosterListings.rows[offset++]?.length ?? 0;
  listings.set(key, count);
}

export function traceRelease(selected: Edition, all = editions, hashes = digests) {
  const { slug, year, sha256 } = selected;
  const release = releases.find(r => r.slug === slug && r.year === year);
  if (!release || !all.includes(selected)) return null;
  const history = historyFor(all, selected);
  if (history.withdrawn) return null;
  const links = releaseLinks(release);
  const sourceMatches = !!history.source && selected.status === "verified" && release.status === "Verified"
    && release.url === selected.url && release.sha256 === sha256 && pinned[slug + "." + year] === sha256;
  function projection(name: Artifact, count: number, unit: string, method: string, valid = true) {
    const matched = hashes.get(name) === proof.snapshots[name];
    const reason = !sourceMatches ? "Source edition differs from the rebuild" :
      !matched ? "Snapshot changed since the rebuild" : !valid || !count ? "Projection could not be reconciled" : null;
    return { name, builder: builds[name], snapshotSha256: proof.snapshots[name], method, unit,
      reason, count: reason ? null : count };
  }
  const fields = coverage[sha256];
  const artifacts = [projection("publicCoverage", fields ? Object.keys(fields.populated).length : 0, "field counts",
    "Count populated values across every source row.", fields?.rows === release.rows)];
  const numeric: Record<string, object> = publicNumbers;
  artifacts.push(projection("publicNumbers", Object.keys(numeric[sha256] ?? {}).length, "numeric fields",
    "Count invalid values, zeroes and scores outside final games.", fields?.rows === release.rows));
  if (slug === "nba-team-stats") {
    artifacts.push(projection("teamBenchmarks", teamBenchmarks.filter(r => r.year === year).length, "team rows",
      "Pivot nine measures per team including games played."));
  } else if (slug === "nba-schedule") {
    artifacts.push(projection("publicLookup", publicLookup.games.filter(r => r[0] === year).length, "completed games",
      "Keep final games and collapse repeat event IDs."));
  } else if (slug === "nba-rosters" || slug === "mbb-rosters") {
    const tally = listings.get((slug === "nba-rosters" ? "NBA" : "MBB") + "." + year);
    const names = projection("publicLookup", tally?.names ?? 0, "team and spelling pairs",
      "Skip team placeholders and group identical spellings within each team.");
    artifacts.push(names, projection("rosterListings", tally?.entries ?? 0, "roster listings",
      "Retain separate listings for repeated spellings. Positions and equality groups use the lookup order.",
      !names.reason && offset === rosterListings.rows.length));
  }
  return {
    edition: editionId(selected), slug, year, checked: selected.checked, sourceMatches,
    sha256, sourceRows: sourceMatches ? release.rows : null,
    source: sourceMatches ? release.url : null, verification: links.quality,
    provenance: SITE + "/data/releases?edition=" + editionId(selected) + "#lineage",
    attribution: "ESPN via SportsDataverse", license, artifacts,
  };
}

export type Trace = NonNullable<ReturnType<typeof traceRelease>>;
