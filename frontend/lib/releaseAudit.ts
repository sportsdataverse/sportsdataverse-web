import { type PublicRelease } from "./publicQuality.ts";
import { releaseLinks } from "./qualityView.ts";
import { license } from "./publicData.ts";

export function releaseAudit(files: PublicRelease[]) {
  return files.map(file => {
    const older = files.filter(r => r.slug === file.slug && r.year < file.year)
      .sort((a, b) => b.year - a.year)[0];
    const delta = older ? file.rows - older.rows : null;
    const pct = delta !== null && older.rows > 0 ? delta / older.rows * 100 : null;
    const gap = older ? file.year - older.year - 1 : null;
    const repeated = files.some(other => other !== file && other.sha256 === file.sha256);
    const shared = files.some(other => other !== file && other.url === file.url);
    const age = Math.floor((Date.parse(file.checked) - Date.parse(file.updated)) / 86400000);
    const flags = [
      file.status !== "Verified" && file.status,
      repeated && "Repeated digest",
      shared && "Shared URL",
      gap && "Season gap",
      pct !== null && Math.abs(pct) >= 5 && "Row change at least 5%",
      (!Number.isFinite(age) || age < 0) && "Check timestamp",
    ].filter(Boolean).join(" / ");
    return {
      ...file, days_at_snapshot: Number.isFinite(age) && age >= 0 ? age : null,
      prior_year: older?.year ?? null, prior_rows: older?.rows ?? null, prior_sha256: older?.sha256 ?? null,
      intervening_seasons: gap, row_change: delta, percent_change: pct,
      repeated_digest: repeated, shared_url: shared, flags: flags || "None",
      verify: releaseLinks(file).quality, attribution: "ESPN via SportsDataverse", license,
    };
  });
}
