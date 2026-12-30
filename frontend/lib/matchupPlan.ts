import { SITE } from "./metadata.ts";
import { license } from "./publicData.ts";
import { releases } from "./publicQuality.ts";
import { releaseLinks } from "./qualityView.ts";
import { sqlExampleLink } from "./sqlExamples.ts";
import { measures, sampleNote, sqlTeams, teamExample, teamGames } from "./sqlTeams.ts";

export const guideSeasons = ["2026", "2025", "2024"];
export type GuideSearch = { team?: string | string[]; opponent?: string | string[]; season?: string | string[] };

export function matchupPlan({ team, opponent, season }: GuideSearch) {
  const first = sqlTeams.find(t => t.code === team);
  const second = sqlTeams.find(t => t.code === opponent);
  const year = guideSeasons.find(s => s === season);
  if (!first || !second || !year || first === second) return null;

  const pair = { team: first.code, opponent: second.code };
  const file = year + ".csv";
  const title = first.name + " vs. " + second.name + " · " + year;
  const path = "/data/guide?" + new URLSearchParams({ ...pair, season: year }) + "#matchup";
  const games = [
    { name: "Head-to-head games", href: teamGames(file, first.name, second.name) },
    ...[first, second].map(t => ({ name: t.code + " game log", href: teamGames(file, t.name) })),
  ];
  const stats = measures.map(m => {
    const sample = teamExample(m.id, first.code, second.code)!;
    return { name: m.name, href: sqlExampleLink(file, sample.sql, sample)! };
  });
  const sources = releases.filter(r => r.year === Number(year) && ["nba-schedule", "nba-team-stats"].includes(r.slug));
  const checks = sources.map(r => ({ name: "Verify " + r.file, href: releaseLinks(r).path }));
  const note = sampleNote(file, first.code, second.code);
  const notes = [
    "# " + title, "", SITE + path, "",
    "Use the schedule for meetings and game logs. The SQL queries compare the two teams in the published stats file.",
    ...(note ? ["", note, ""] : []),
    ...[...games, ...stats, ...checks].map(link => "- [ ] [" + link.name + "](" + SITE + link.href + ")"),
    "", "## Sources", "", "ESPN via SportsDataverse · CC BY 4.0 · " + license,
    ...sources.map(r => "- [" + r.file + "](" + r.url + ") · SHA-256 " + r.sha256),
    "", "## Findings", "",
  ].join("\n");
  return { ...pair, year, title, note, path, games, stats, checks, notes };
}
