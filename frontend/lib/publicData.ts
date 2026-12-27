import { seasons } from "../content/publicSeasons.ts";

export const archive = "https://github.com/sportsdataverse/sportsdataverse-data";
export const license = "https://creativecommons.org/licenses/by/4.0/";

const fieldGuide = {
  season: ["Integer", "Year the basketball season ends."],
  team_abbreviation: ["Text", "Short team code for this season."],
  team_display_name: ["Text", "Full team name as published for this season."],
  stat_name: ["Text", "Metric key. avgRebounds means total rebounds per game."],
  value: ["Number", "Unformatted statistic in the unit defined by stat_name."],
  game_date: ["Date", "Calendar date in the published schedule."],
  home_display_name: ["Text", "Designated home team, including at neutral sites."],
  away_display_name: ["Text", "Designated visiting team."],
  home_score: ["Integer", "Points scored by the designated home team."],
  away_score: ["Integer", "Points scored by the visiting team."],
  full_name: ["Text", "Player name on this roster. Names can repeat."],
  position_abbreviation: ["Text", "Listed position, such as G for guard."],
};
type Field = keyof typeof fieldGuide;
type Entry = {
  slug: string; league: "NBA" | "MBB"; title: string; tag: string; stem: string;
  grain: string; fields: Field[]; keys: Field[];
};
const roster = {
  title: "Player rosters", stem: "rosters", grain: "One player on a team roster",
  fields: ["season", "full_name", "team_display_name", "position_abbreviation"],
  keys: ["season", "team_display_name", "full_name"],
} satisfies Omit<Entry, "slug" | "league" | "tag">;

// Public archive only. Never derive visibility, counts or samples from a platform inventory.
const approved: Entry[] = [
  {
    slug: "nba-team-stats", league: "NBA", title: "Team season statistics",
    tag: "espn_nba_team_season_stats", stem: "team_season_stats", grain: "One metric per team and season",
    fields: ["season", "team_abbreviation", "team_display_name", "stat_name", "value"],
    keys: ["season", "team_abbreviation", "stat_name"],
  },
  {
    slug: "nba-schedule", league: "NBA", title: "Schedule and scores",
    tag: "espn_nba_schedules", stem: "nba_schedule", grain: "One scheduled game",
    fields: ["season", "game_date", "away_display_name", "away_score", "home_display_name", "home_score"],
    keys: ["game_date", "away_display_name", "home_display_name"],
  },
  { ...roster, slug: "nba-rosters", league: "NBA", tag: "espn_nba_rosters" },
  { ...roster, slug: "mbb-rosters", league: "MBB", tag: "espn_mens_college_basketball_rosters" },
];

export function publicCatalog(input: typeof seasons) {
  return approved.flatMap(entry => {
    const releases = input
      .filter(s => s.tag === entry.tag && s.file === entry.stem + "_" + s.year + ".csv")
      .map(({ file, year, rowCount, sha256, updated, sample }) => ({
        file, year, rowCount, sha256, updated,
        url: archive + "/releases/download/" + entry.tag + "/" + file,
        sample: sample.map(row => Object.fromEntries(entry.fields.map(field =>
          [field, (row as Record<string, string | number>)[field]]))),
      }))
      .sort((a, b) => b.year - a.year);
    if (!releases.length) return [];
    return [{ ...entry, releases, definitions: entry.fields.map(field => ({
      Field: field, Type: fieldGuide[field][0], Definition: fieldGuide[field][1],
    })) }];
  });
}
export const datasets = publicCatalog(seasons);
export const searchCatalog = (query: string, league: string) =>
  datasets.filter(d => {
    if (league && d.league !== league) return false;
    const text = [d.title, d.league, d.grain, ...d.fields, ...d.releases.map(r => r.year),
      ...d.definitions.map(f => f.Definition)].join(" ").toLowerCase();
    return query.toLowerCase().trim().split(/\s+/).every(token => text.includes(token));
  });
