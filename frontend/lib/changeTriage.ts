import { availability } from "./availability.ts";
import { checked, qualityReports, releases, type PublicRelease } from "./publicQuality.ts";
import { releaseAudit } from "./releaseAudit.ts";
import counts from "../content/publicCoverage.json" with { type: "json" };
import lookup from "../content/publicLookup.json" with { type: "json" };

export function seasonPhase(year: number, league: string, timestamp: string) {
  const date = new Date(timestamp);
  const month = date.getUTCMonth() + 1;
  const end = league === "NBA" ? 7 : league === "MBB" ? 4 : null;
  if (!end || !month) return "Unknown";
  const offset = 12 * (date.getUTCFullYear() - year) + month;
  if (offset === -2 || offset === end) return "Season boundary";
  if (offset < -2) return "Preseason";
  return offset > end ? "After season" : "In season";
}

export function fieldChanges(before: string[], after: string[]) {
  return {
    added: after.filter(field => !before.includes(field)),
    removed: before.filter(field => !after.includes(field)),
  };
}

function names(league: string, release: PublicRelease) {
  if (!release.slug.endsWith("-rosters")) return null;
  let listed = 0;
  const teams = new Map<string, Set<string>>();
  for (const [sport, year, team, players] of lookup.rosters as [string, number, string, string[]][]) {
    if (year !== release.year || sport !== league) continue;
    for (const name of players) {
      listed++;
      const clubs = teams.get(name) ?? new Set<string>();
      clubs.add(team);
      teams.set(name, clubs);
    }
  }
  return {
    listed, distinct: teams.size, extra: listed - teams.size,
    multi: [...teams.values()].filter(clubs => clubs.size > 1).length,
  };
}

export function triage(slug: string, year: number) {
  const report = qualityReports.find(x => x.dataset.slug === slug);
  const current = releaseAudit(releases).find(x => x.slug === slug && x.year === year);
  if (!report || !current) return null;
  const { league, fields } = report.dataset;
  const prior = releases.find(x => x.slug === slug && x.year === current.prior_year);
  const verified = availability(counts).filter(row => row.slug === slug);
  function snapshot(release: PublicRelease) {
    const coverage = verified.map(row => ({ field: row.field, cell: row.cells.find(c => c.year === release.year)! }));
    const measured = counts[release.sha256 as keyof typeof counts];
    const projected = measured?.rows === release.rows
      ? fields.filter(field => Object.hasOwn(measured.populated, field)) : null;
    const phase = seasonPhase(release.year, league, release.updated);
    return {
      release, phase, coverage, projected, names: names(league, release),
      partial: phase !== "After season" || release.status !== "Verified",
    };
  }
  const after = snapshot(current);
  const before = prior && snapshot(prior);
  const age = current.days_at_snapshot;
  const scheduled = seasonPhase(year, league, checked);
  const timing = scheduled === "After season" ? "No daily deadline for an archived season"
    : scheduled !== "In season" || age === null || !report.cadence.startsWith("Daily") ? "Unknown"
    : age >= 1 ? "At least one day since publication" : "Published within one day";
  const changes = before?.projected && after.projected ? fieldChanges(before.projected, after.projected) : null;
  const completeNames = before?.names?.listed === prior?.rows && after.names?.listed === current.rows;
  const delta = before?.names && after.names && completeNames
    ? { distinct: after.names.distinct - before.names.distinct, extra: after.names.extra - before.names.extra } : null;
  return { after, before, changes, delta, timing, age, cadence: report.cadence || "Unknown", flags: current.flags };
}
