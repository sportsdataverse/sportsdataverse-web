import { SITE } from "./metadata.ts";
import type { PublicRelease } from "./publicQuality.ts";
import { releaseLinks } from "./qualityView.ts";

export const releaseId = (r: PublicRelease) => r.slug + "." + r.year;

// Accept complete plans only. Never silently drop files from a shared selection.
export function parsePlan(files: string | string[] | undefined, releases: PublicRelease[]) {
  if (files === undefined) return [];
  if (!files || typeof files !== "string") return null;
  const ids = files.split(",");
  const selected = releases.map(releaseId).filter(id => ids.includes(id));
  return selected.length === ids.length ? selected : null;
}

export function toggleFiles(ids: string[], group: string[]) {
  const other = ids.filter(id => !group.includes(id));
  return group.every(id => ids.includes(id)) ? other : [...other, ...group];
}

export function releasePlan(releases: PublicRelease[], ids: string[]) {
  // Archive order makes the manifest independent of click order and URL parameters.
  const selected = releases.filter(r => ids.includes(releaseId(r)));
  const path = "/data/releases" + (selected.length
    ? "?" + new URLSearchParams({ files: selected.map(releaseId).join(",") }) : "");
  return {
    path, link: SITE + path,
    urls: selected.map(r => r.url).join("\n"),
    rows: selected.reduce((total, r) => total + r.rows, 0),
    selected,
  };
}

export function releaseManifest(plan: ReturnType<typeof releasePlan>, license: string) {
  return {
    version: 1, link: plan.link, totalRows: plan.rows,
    files: plan.selected.map(r => {
      const links = releaseLinks(r);
      return {
        dataset: r.slug, name: r.name, season: r.year, file: r.file,
        rows: r.rows, published: r.updated, sha256: r.sha256, url: r.url,
        catalog: SITE + links.catalog, quality: links.quality,
        attribution: "ESPN via SportsDataverse", license,
      };
    }),
  };
}
