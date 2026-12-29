import { archive, datasets } from "./publicData.ts";

type Observation = {
  checked: string;
  updated?: string;
  due?: string;
  corrected?: string;
  valid: boolean;
};

export function qualityStatus({ checked, updated, due, corrected, valid }: Observation) {
  const checkedAt = Date.parse(checked);
  if (!Number.isFinite(checkedAt)) throw Error("Expected a valid snapshot time");
  if (!updated) return { label: "Missing", at: checked };
  const release = Date.parse(updated);
  if (!valid || !Number.isFinite(release) || release > checkedAt ||
      (due && !Number.isFinite(Date.parse(due))) ||
      (corrected && !(Date.parse(corrected) >= release && Date.parse(corrected) <= checkedAt))) {
    return { label: "Check failed", at: checked };
  }
  if (due && checkedAt > Date.parse(due) && Date.parse(corrected ?? updated) < Date.parse(due)) {
    return { label: "Late", at: due };
  }
  if (corrected) return { label: "Corrected", at: corrected };
  return { label: "Verified", at: updated };
}

export const checked = "2026-12-27T20:04:00Z";
const postponed = new Map([[2024, 2], [2025, 5], [2026, 4]]);

export const qualityReports = datasets.map(dataset => ({
  dataset,
  cadence: dataset.league === "NBA" ? "Daily in season, late October to mid-July"
    : "Daily in season, late October to April",
  rows: dataset.releases.map(r => {
    // Completed seasons have no next daily publication due.
    const valid = r.rowCount > 0 && /^[a-f0-9]{64}$/.test(r.sha256) && r.sample.length > 0
      && r.sample.every(row => row.season === r.year && dataset.fields.every(field => row[field] != null));
    const status = qualityStatus({ checked, updated: r.updated, valid });
    return {
      Season: r.year, "Release rows": r.rowCount, "Published UTC": r.updated, Check: status.label, "Status UTC": status.at,
      Coverage: dataset.slug === "nba-schedule" ? (postponed.has(r.year) ? postponed.get(r.year) + " postponed records" : "Count unavailable")
        : dataset.slug === "nba-team-stats" ? "30 teams · 46 metrics" : "Roster entries can repeat",
    };
  }),
}));
// A public issue draft includes only versioned public fields, never URL state or an account.
export function reportLink(tag: string, year: number) {
  const release = datasets.find(d => d.tag === tag)?.releases.find(r => r.year === year);
  if (!release) return null;
  const params = new URLSearchParams({
    title: "Check " + tag + " / " + release.file,
    body: [release.url, "Published " + release.updated, "SHA-256 " + release.sha256, "",
      "Which public row and field look incorrect?", "", "What did you expect and why?"].join("\n"),
  });
  return archive + "/issues/new?" + params;
}

// Project only verifier fields into the client. Keep samples, reports and definitions on the server.
export const releases = qualityReports.flatMap(({ dataset, rows }) =>
  dataset.releases.map(release => ({
    checked, slug: dataset.slug, name: dataset.league + " · " + dataset.title, year: release.year,
    file: release.file, url: release.url, sha256: release.sha256, updated: release.updated,
    rows: release.rowCount, status: rows.find(row => row.Season === release.year)?.Check ?? "Missing",
  })));

export type PublicRelease = (typeof releases)[number];
