import { cheatsheetHref, extraCheatsheets } from "./cheatsheets.ts";
import { pipelinesByPackage, pipelinesForPackage, type EcosystemSummary, type PipelineLink } from "./ecosystemStatus.ts";
import { cranDoi, cranHref, isFlagship, packageOrder } from "./packageOrder.ts";
import type { PublicPackage } from "./packageVisibility.ts";
import { packages as examples } from "./publicPackages.ts";

export type DirectoryPackage = Pick<PublicPackage, "_id" | "title" | "repoType" | "sports" | "content" | "sourceHref" |
  "docsHref" | "dataRepoHref" | "logoHref"> & {
  flagship: boolean; releaseHref?: string; sheet: string | null; extraSheets: { href: string; label: string }[]; cran: string | null; doi: string | null;
};
export type DirectorySection = { title: string; note: string; items: DirectoryPackage[] };
export type DirectoryStatus = Promise<Record<string, PipelineLink[]> | null>;

function webLink(raw?: string) {
  if (!raw || !/^https?:\/\//i.test(raw)) return;
  try {
    const url = new URL(raw);
    if (!url.username && !url.password) return raw;
  } catch { return; }
}

// Use the published installation guide only when the directory read fails.
// A successful read of an empty collection must stay empty.
const starters = examples.map(({ language, repo, command, version, source }): PublicPackage & { releaseHref: string } => ({
  _id: "starter-" + language,
  title: language === "R" ? "hoopR" : "sportsdataverse",
  repoType: language === "JavaScript" ? "Node.js" : language === "Python" ? "Python" : "R",
  sports: language === "R" ? "Basketball" : "Multiple sports",
  content: "Example release " + version + " · " + command, sourceHref: repo, releaseHref: source,
}));

function card(pkg: PublicPackage, releaseHref?: string): DirectoryPackage {
  const { _id, title, sports, content, repoType } = pkg;
  return {
    _id, title, sports, content, repoType, releaseHref, flagship: isFlagship(pkg),
    docsHref: webLink(pkg.docsHref), sourceHref: webLink(pkg.sourceHref) ?? "",
    dataRepoHref: webLink(pkg.dataRepoHref), logoHref: webLink(pkg.logoHref),
    sheet: cheatsheetHref(title, repoType), extraSheets: extraCheatsheets(title), cran: cranHref(pkg), doi: cranDoi(pkg),
  };
}

export function directorySections(rows: PublicPackage[] | null): DirectorySection[] {
  const packages = rows === null ? starters.map(s => card(s, s.releaseHref)) : rows.map(p => card(p));
  return [
    { title: "Python", note: "pip / conda" },
    { title: "R", note: "CRAN / r-universe" },
    { title: "Node.js", note: "npm" },
  ].map(section => ({
    ...section,
    items: packages.filter(p => p.repoType === section.title).sort(packageOrder),
  }));
}

// This promise is read inside each card's own status boundary. Never hold
// the directory controls or the search index behind a second upstream read.
export async function directoryStatus(sections: DirectorySection[], summary: Promise<EcosystemSummary | null>) {
  const snapshot = await summary;
  if (!snapshot) return null;
  const index = pipelinesByPackage(snapshot);
  return Object.fromEntries(sections.flatMap(section => section.items.map(pkg =>
    [pkg._id, pipelinesForPackage(index, pkg) ?? []] as const)));
}
