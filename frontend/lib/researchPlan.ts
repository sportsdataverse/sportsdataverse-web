import { SITE } from "./metadata.ts";
import { releases } from "./publicQuality.ts";
import { license } from "./publicData.ts";
import { releaseLinks } from "./qualityView.ts";
import { sqlTeams, teamGames, sampleNote } from "./sqlTeams.ts";

export const topics = [
  ["scoring", "Scoring and shooting"],
  ["workload", "Rest and game outcomes"],
  ["roster", "Roster continuity"],
] as const;
export type ResearchSearch = Record<string, string | string[] | undefined>;

export function researchPlan({ topic = "scoring", team = "BOS", season = "2025" }: ResearchSearch) {
  const choice = topics.find(([key]) => key === topic);
  const club = sqlTeams.find(t => t.code === team);
  if (!choice || !club || typeof season !== "string" || !["2024","2025","2026"].includes(season)) return null;
  const [key, title] = choice;
  const roster = key === "roster";
  if (roster && season === "2024") return null;
  const yearB = season === "2026" ? "2025" : "2026";
  const years = roster ? [season, yearB] : [season];
  const dataset = roster ? "nba-rosters" : key === "scoring" ? "nba-team-stats" : "nba-schedule";
  const field = roster ? "full_name" : key === "scoring" ? "value" : "game_date";
  const sources = years.map(y => {
    const r = releases.find(r => r.slug === dataset && r.year === Number(y))!;
    return { file: r.file, sha256: r.sha256, url: r.url, check: releaseLinks(r).path };
  });
  const steps = [
    { id: "field", label: "Check the definition of " + field, href: "/data/fields?" + new URLSearchParams({dataset, season, field}) },
    ...sources.map(s => ({ id: s.file, label: "Verify " + s.file, href: s.check })),
    { id: "profile", label: "Inspect missing and repeated values in the CSV", href: "/data/profile" },
  ];
  const file = season + ".csv";
  let caution: string;
  if (key === "scoring") {
    steps.push(
      { id: "games", label: "Check the number of games behind each average", href: "/data/recipes?file=" + file + "&example=games#lesson" },
      { id: "rank", label: "Compare points per game with the median", href: "/data/benchmarks?" + new URLSearchParams({ team: club.code, season, metric: "avgPoints", min: "82" }) + "#results" },
      { id: "shooting", label: "Calculate effective field goal percentage", href: "/data/recipes?file=" + file + "&example=efg#lesson" },
    );
    caution = sampleNote(file, "", "") || "Scoring averages also reflect pace. Shooting efficiency measures a different part of the offense.";
  } else if (key === "workload") {
    steps.push(
      { id: "results", label: "Record the overall win rate and margin", href: teamGames(file, club.name) + "#results" },
      { id: "rest", label: "Compare back-to-backs with longer breaks", href: "/data/rest?" + new URLSearchParams({team: club.name, season}) + "#report" },
    );
    caution = "Rest splits describe the schedule. Opponents and home court can also affect margins.";
  } else {
    for (const y of years) steps.push({ id: "players" + y, label: "Review names for " + y,
      href: "/data/lookup?" + new URLSearchParams({league:"NBA", kind:"Player", team:club.name, exact:"1", season:y}) + "#results" });
    steps.push({ id: "continuity", label: "Check names shared by both rosters",
      href: "/data/rosters?" + new URLSearchParams({league:"NBA", a:club.name, yearA:season, b:club.name, yearB}) + "#compare" });
    caution = "Treat matching names as leads. Different people can share a name, and spelling can change.";
  }
  const path = "/data/research?" + new URLSearchParams({topic:key, team:club.code, season});
  return { topic:key, team:club.code, season, path, title: club.name + " · " + years.join(" to ") + " · " + title,
    sources, steps, caution, attribution:"ESPN via SportsDataverse · " + license, url: SITE + path };
}
export type ResearchPlan = NonNullable<ReturnType<typeof researchPlan>>;
