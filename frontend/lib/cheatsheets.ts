/**
 * The cheat-sheet catalogue — one entry per printable PDF under
 * `public/cheatsheets/`, and the lookup that puts a download button on a
 * package card.
 *
 * `SHEETS` is the single source of truth: `/cheatsheets` renders it, and the
 * package-card lookup below is derived from it, so adding a sheet is one entry
 * plus the PDF. Nothing here touches the database.
 *
 * `covers` lists the packages a sheet documents. It is usually one, but
 * `sdvplotR-cfb4th-cfbseedR.pdf` is a single sheet spanning several packages,
 * which is why the card lookup is a many-to-one map rather than a 1:1 pairing.
 */

export type Ecosystem = "R" | "Python" | "Node.js";

export type Cheatsheet = {
  /** Filename under `public/cheatsheets/`. */
  file: string;
  /** Display title. */
  title: string;
  /** Packages this sheet documents; drives the package-card lookup. */
  covers: string[];
  /**
   * Packages this sheet also documents that have a sheet of their own. Their
   * card keeps its own sheet and adds a second link, with `label` as its text.
   */
  alsoCovers?: { packages: string[]; label: string };
  ecosystem: Ecosystem;
  /** Distinct content pages — NOT the PDF's page count, which multiplies by variant. */
  pages: number;
  /** Print variants bundled in the one PDF. */
  variants: string;
  blurb: string;
  /** Docs site for the package(s), for the "docs" link beside the download. */
  docs: string;
  /** True for the ecosystem-wide metapackage sheets. */
  flagship?: boolean;
};

export const SHEETS: Cheatsheet[] = [
  // --- flagships -----------------------------------------------------------
  {
    file: "sportsdataverse-R.pdf",
    title: "sportsdataverse (R)",
    covers: ["sportsdataverse"],
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "The R metapackage at a glance — every member package, what it loads, and the one-line installs that pull the ecosystem together.",
    docs: "https://r.sportsdataverse.org",
    flagship: true,
  },
  {
    file: "sportsdataverse-py.pdf",
    title: "sportsdataverse (Python)",
    covers: ["sportsdataverse-py"],
    ecosystem: "Python",
    pages: 6,
    variants: "4 style variants",
    blurb:
      "The largest sheet in the set: the Python package's loaders, the ESPN wrapper families across every league, and the top-level namespace.",
    docs: "https://py.sportsdataverse.org",
    flagship: true,
  },
  {
    file: "sportsdataverse-js.pdf",
    title: "sportsdataverse (Node.js)",
    covers: ["sportsdataverse-js"],
    ecosystem: "Node.js",
    pages: 4,
    variants: "4 colour themes, light + dark",
    blurb:
      "The JavaScript client at 4.1.0 (main; npm has 4.0.0) — sportsdataverse-py's names, the cross-league ESPN layer, 27 native and provider families, the dataset loaders and the error vocabulary.",
    docs: "https://js.sportsdataverse.org",
    flagship: true,
  },

  // --- R packages ----------------------------------------------------------
  {
    file: "cfbfastR.pdf",
    title: "cfbfastR",
    covers: ["cfbfastR"],
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "College football at 3.1.0 (main; CRAN has 3.0.0) — all 93 CFBD endpoints, now with punting, the ESPN, Fox and Yahoo families, release loaders, model calculators and the companion packages.",
    docs: "https://cfbfastR.sportsdataverse.org",
  },
  {
    file: "hoopR.pdf",
    title: "hoopR",
    covers: ["hoopR"],
    ecosystem: "R",
    pages: 4,
    variants: "light + dark",
    blurb:
      "Men's basketball at 3.2.0 (main; CRAN has 3.1.0) — the college game, the NBA, the G League and 23 international league families, with ESPN loaders, the full stats.nba.com wrapper, KenPom, Torvik and CollegeBasketballData, and team and player id crosswalks.",
    docs: "https://hoopR.sportsdataverse.org",
  },
  {
    file: "wehoop.pdf",
    title: "wehoop",
    covers: ["wehoop"],
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "Women's basketball at 3.1.0 (main; CRAN has 3.0.0) — the WNBA and women's college game from ESPN and stats.wnba.com, eight international league families, the WNBA stats release loaders and id crosswalks.",
    docs: "https://wehoop.sportsdataverse.org",
  },
  {
    file: "baseballr.pdf",
    title: "baseballr",
    covers: ["baseballr"],
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "Baseball from every angle — MLB Stats API, Statcast, FanGraphs, Baseball Reference and NCAA baseball.",
    docs: "https://billpetti.github.io/baseballr/",
  },
  {
    file: "fastRhockey.pdf",
    title: "fastRhockey",
    covers: ["fastRhockey"],
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "Hockey play-by-play and box scores at 1.1.0 (main; CRAN has 1.0.0) — the NHL, the PWHL, the AHL, the CHL junior leagues (OHL, WHL, QMJHL), 13 European leagues, college hockey, the ESPN and Fox families, plus loaders for game predictions, team ratings and goalie GSAx (empty until published).",
    docs: "https://fastRhockey.sportsdataverse.org",
  },
  {
    file: "oddsapiR.pdf",
    title: "oddsapiR",
    covers: ["oddsapiR"],
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "Sportsbook odds, lines and player props from The Odds API — every sport key and market in one reference.",
    docs: "https://oddsapiR.sportsdataverse.org",
  },
  {
    file: "sdvplotR-cfb4th-cfbseedR.pdf",
    title: "sdvplotR · cfb4th · cfbseedR",
    // sdvplotR keeps its own sheet and links this one second. cfbplotR is
    // retired; its card points here for the cfbplotR -> sdvplotR map on page 1.
    covers: ["cfbplotR", "cfb4th", "cfbseedR"],
    alsoCovers: { packages: ["sdvplotR"], label: "College football cheat sheet" },
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "The college football toolkit sheet: team and conference logos, headshots, tables and fields with sdvplotR 0.3.0 (league = \"cfb\"), fourth-down decisions back to 2004 with cfb4th 0.3.0, and season simulation with CFP seeding in cfbseedR 0.3.0.",
    docs: "https://cfbseedR.sportsdataverse.org",
  },
  {
    file: "sportyR.pdf",
    title: "sportyR",
    covers: ["sportyR"],
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "Regulation playing surfaces for every major sport, drawn to scale and ready to plot tracking data on.",
    docs: "https://sportyR.sportsdataverse.org",
  },
  {
    file: "mlbplotR.pdf",
    title: "mlbplotR",
    covers: ["mlbplotR"],
    ecosystem: "R",
    pages: 2,
    variants: "light + dark",
    blurb:
      "MLB team logos, caps and player headshots as ggplot2 scales, geoms and gt helpers.",
    docs: "https://camdenk.github.io/mlbplotR/",
  },
  {
    file: "sdvplotR.pdf",
    title: "sdvplotR",
    covers: ["sdvplotR"],
    ecosystem: "R",
    pages: 4,
    variants: "4 colour themes, light + dark",
    blurb:
      "Team logos, wordmarks, headshots and colours for 94 leagues in ggplot2, gt, reactable, plotly, ggiraph and leaflet, plus team tiers, surfaces and coordinates (0.3.0).",
    docs: "https://sdvplotR.sportsdataverse.org",
  },

  // --- Python --------------------------------------------------------------
  {
    file: "sportypy.pdf",
    title: "sportypy",
    covers: ["sportypy"],
    ecosystem: "Python",
    pages: 1,
    variants: "light + dark",
    blurb: "sportyR's Python twin — the same to-scale surfaces for matplotlib.",
    docs: "https://sportypy.sportsdataverse.org",
  },
  {
    file: "sdvplot.pdf",
    title: "sdvplot",
    covers: ["sdvplot"],
    ecosystem: "Python",
    pages: 4,
    variants: "4 colour themes, light + dark",
    blurb:
      "Team logos, wordmarks, headshots and colours for 94 leagues on nine Python plotting libraries, plus the great_tables toolkit, surfaces and coordinates (0.4.0).",
    docs: "https://sdvplot.sportsdataverse.org",
  },

  // --- Node.js -------------------------------------------------------------
  {
    file: "sdvplot-js.pdf",
    title: "sdvplot-js",
    covers: ["sdvplot-js"],
    ecosystem: "Node.js",
    pages: 4,
    variants: "4 colour themes, light + dark",
    blurb:
      "@sportsdataverse/sdvplot, sporty and sdvtables — team marks and colours for 94 leagues on 24 libraries, playing surfaces, shot charts, linked interactivity and themed tables (0.5.0).",
    docs: "https://plot.sportsdataverse.org",
  },
];

/** `/cheatsheets/<file>` for a sheet. */
export function sheetHref(sheet: Cheatsheet): string {
  return `/cheatsheets/${sheet.file}`;
}

/** Normalise a package title to the lookup key: lowercase alphanumerics only. */
function key(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Derived from SHEETS.covers, so a new sheet needs no second edit here. */
const BY_PACKAGE: Record<string, string> = Object.fromEntries(
  SHEETS.filter((s) => !s.flagship).flatMap((s) => s.covers.map((c) => [key(c), s.file]))
);

/** Flagship metapackage sheets, one per ecosystem, keyed by card repoType. */
const FLAGSHIP_BY_REPO_TYPE: Record<string, string> = Object.fromEntries(
  SHEETS.filter((s) => s.flagship).map((s) => [s.ecosystem, s.file])
);

export function cheatsheetHref(title: unknown, repoType?: unknown): string | null {
  const k = key(title);
  // The flagship cards all title-start with "sportsdataverse" and only differ
  // by repoType, so the ecosystem — not the title — picks the sheet.
  if (k.startsWith("sportsdataverse")) {
    const flagship = FLAGSHIP_BY_REPO_TYPE[String(repoType ?? "")];
    return flagship ? `/cheatsheets/${flagship}` : null;
  }
  const file = Object.hasOwn(BY_PACKAGE, k) ? BY_PACKAGE[k] : undefined;
  return file ? `/cheatsheets/${file}` : null;
}

/** Further sheets for a package, beside its own: `alsoCovers` seen from the card. */
export function extraCheatsheets(title: unknown): { href: string; label: string }[] {
  const k = key(title);
  return SHEETS.flatMap((s) =>
    s.alsoCovers?.packages.some((p) => key(p) === k)
      ? [{ href: sheetHref(s), label: s.alsoCovers.label }]
      : []
  );
}
