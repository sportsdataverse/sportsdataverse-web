import { archive, datasets, license } from "./publicData.ts";

export const packages = [
  { language: "R", repo: "hoopR", version: "v3.1.0", license: "LICENSE.md",
    command: 'install.packages("hoopR")',
    example: 'plays <- hoopR::load_nba_pbp(seasons = 2025)\nhead(plays, 3)' },
  { language: "Python", repo: "sportsdataverse-py", version: "v0.2.0", license: "LICENSE",
    command: "python -m pip install sportsdataverse",
    example: "from sportsdataverse.nba import load_nba_team_boxscore\nbox = load_nba_team_boxscore(seasons=[2025])\nprint(box.head(3))" },
  { language: "JavaScript", repo: "sportsdataverse-js", version: "v4.0.0", license: "LICENSE",
    command: "npm install sportsdataverse",
    example: 'import sdv from "sportsdataverse";\nconst rows = await sdv.nba.loadNbaPbp({ seasons: 2025, columns: ["text"] });\nconsole.log(rows.slice(0, 3));' },
].map(p => {
  const repo = "https://github.com/sportsdataverse/" + p.repo;
  return { ...p, repo, source: repo + "/releases/tag/" + p.version, terms: repo + "/blob/main/" + p.license };
});

export const archiveLinks = [
  archive, archive + "/releases", license, ...packages.flatMap(p => [p.repo, p.source, p.terms]),
  ...datasets.flatMap(d => d.releases.map(r => r.url)),
];
