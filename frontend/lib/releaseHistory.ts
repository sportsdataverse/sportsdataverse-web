import { pins } from "../content/publicEditions.ts";
import { releases } from "./publicQuality.ts";

export type Edition = {
  slug: string;
  year: number;
  published: string | null;
  ingested: string | null;
  checked: string;
  sha256: string;
  asset: number;
  url: string;
  status: "verified" | "unavailable" | "withdrawn";
};

export const editionId = (e: Edition) => [e.slug, e.year, Date.parse(e.checked)].join(".");
export const editions = pins.flatMap(pin => {
  const release = releases.find(r => r.slug === pin.slug && r.year === pin.year);
  if (!release) return [];
  return [pin.checked, pin.rechecked].map((checked): Edition => ({
    slug: pin.slug, year: pin.year, published: pin.published,
    // publicSeasons.ts entered the site in b6d17053b. This is not the upload time.
    ingested: "2026-12-27T20:01:04Z",
    checked, sha256: pin.sha256, asset: pin.asset, url: release.url,
    status: pin.state ?? (release.sha256 === pin.sha256 && release.status === "Verified" ? "verified" : "unavailable"),
  }));
});

export function historyFor(all: Edition[], selected: Edition) {
  const series = all.filter(e => e.slug === selected.slug && e.year === selected.year)
    .sort((a, b) => Date.parse(a.checked) - Date.parse(b.checked));
  const latest = series.at(-1)!;
  const observations = series.map((entry, i) => ({
    entry, label: !i ? "Season first recorded" :
      entry.sha256 === series[i - 1].sha256 ? "Unchanged" : "File revised",
  }));
  const withdrawn = latest.status === "withdrawn" || selected.status === "withdrawn";
  // A named GitHub release URL can be overwritten. Never present a new file
  // as the bytes previously verified under that name.
  const source = withdrawn ? null : series.findLast(e =>
    e.status === "verified" && e.sha256 === selected.sha256 && Date.parse(e.checked) <= Date.parse(selected.checked) &&
    (latest.status === "verified" && latest.sha256 === selected.sha256 || e.url !== latest.url)) ?? null;
  return { observations, source, withdrawn };
}

export function sourceReceipt({ slug, year, published, ingested, checked, sha256, asset, status }: Edition) {
  return JSON.stringify({ slug, year, published, ingested, checked, sha256, asset, status }, null, 2);
}

export function checkAge(e: Edition, now = Date.now()) {
  const elapsed = now - Date.parse(e.checked);
  if (!(elapsed >= 0)) return "Age unavailable";
  const days = Math.floor(elapsed / 86400000);
  return days ? days + (days === 1 ? " day ago" : " days ago") : "Less than one day ago";
}
