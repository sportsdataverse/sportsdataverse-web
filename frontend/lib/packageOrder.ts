// R packages currently on CRAN, checked against cloud.r-project.org/src/contrib/PACKAGES
// on 2026-12-31. Update when a package is accepted or archived.
export const CRAN_PACKAGES = new Set([
  "baseballr",
  "cfbfastR",
  "cfbseedR",
  "fastRhockey",
  "hoopR",
  "mlbplotR",
  "oddsapiR",
  "sdvplotR",
  "sportyR",
  "wehoop",
]);

type Listed = { title?: unknown; repoType?: unknown };

const onCran = (p: Listed) => p.repoType === "R" && CRAN_PACKAGES.has(String(p.title ?? ""));

/** CRAN's canonical package URL for a package on CRAN, else null. */
export function cranHref(p: Listed): string | null {
  return onCran(p) ? `https://CRAN.R-project.org/package=${String(p.title)}` : null;
}

/** The DOI CRAN mints for a package on CRAN, else null. */
export function cranDoi(p: Listed): string | null {
  return onCran(p) ? `10.32614/CRAN.package.${String(p.title)}` : null;
}

export const isFlagship = (p: Listed) =>
  String(p.title ?? "").toLowerCase().startsWith("sportsdataverse");

/**
 * Directory order within a language section: the flagship sportsdataverse*
 * packages, then R packages on CRAN, then the rest; alphabetical within each.
 */
export function packageOrder(a: Listed, b: Listed): number {
  const tier = (p: Listed) => {
    if (p.repoType === "R" && p.title === "sportsdataverse") return -1;
    if (isFlagship(p)) return 0;
    return onCran(p) ? 1 : 2;
  };
  return tier(a) - tier(b) || String(a.title ?? "").localeCompare(String(b.title ?? ""));
}
