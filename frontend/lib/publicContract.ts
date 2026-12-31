// Read-only projections of sdv-db docs/sdv-data-api.public.openapi.json.
// Both snapshots identify as 1.0.0. Pin by revision so older links never follow a moving "latest".
export const editions = [
  { revision: "a840507", date: "2026-12-30" },
  { revision: "c190887", date: "2026-12-15" },
] as const;

type Edition = typeof editions[number]["revision"];
export type ContractSearch = { edition?: string | string[]; operation?: string | string[] };

const controls = ["select", "order", "limit", "offset", "cursor", "format"];
const playerFilters = ["season", "season_type", "team_id", "player_id", "league_id", ...controls];
const players = "WNBA player statistics";
const schedule = "Men’s college basketball schedule";

function playerRead(id: string, title: string, table: string, extra: string) {
  return {
    id, title, dataset: players, path: "/v1/wnba_stats/" + table,
    parameters: playerFilters, fields: ["player_id · integer", "gp · integer", extra],
  };
}

type Read = {
  id: string; title: string; dataset: string; path: string;
  parameters: string[]; fields: string[]; formats?: string[]; required?: string[]; added?: string[];
};

export const reads: Read[] = [
  {
    id: "mbb-schedule", title: "Schedule rows", dataset: schedule, path: "/v1/mbb/schedule",
    parameters: ["season", "season_type", "game_id", "game_date", "date", "id",
      "away_conference_id", "away_id", "away_venue_id", "groups_id", "home_conference_id",
      "home_id", "home_venue_id", "status_type_id", "tournament_id", ...controls],
    fields: ["game_id · integer", "game_date · date", "season · integer"],
  },
  {
    // GET /v1/export/{schema}/{table}. The two required path slots are fixed in this fixture.
    id: "mbb-export", title: "Season download", dataset: schedule, path: "/v1/export/mbb/schedule",
    parameters: ["season", "format"], fields: [], formats: ["parquet", "csv"], required: ["season"],
  },
  {
    id: "wnba-plays", title: "Play rows", dataset: "WNBA play-by-play", path: "/v1/wnba_stats/pbp",
    parameters: ["season", "game_id", "team_id", "action_id", "person_id", ...controls],
    added: ["ft_trip_id"], fields: ["game_id · string", "action_number · integer", "season · integer"],
  },
  playerRead("wnba-frozen", "Frozen player seasons", "player_season_stats", "fgm · integer"),
  playerRead("wnba-base", "Base totals", "player_stats_base", "fgm · integer"),
  playerRead("wnba-advanced", "Advanced totals", "player_stats_advanced", "e_off_rating · number"),
];

export function selectContract({ edition, operation }: ContractSearch) {
  const snapshot = edition === undefined || edition === "current" ? editions[0]
    : editions.find(item => item.revision === edition);
  const read = operation === undefined ? reads[0] : reads.find(item => item.id === operation);
  return snapshot && read ? { snapshot, read } : null;
}

export function contractLink(edition: Edition, operation: string) {
  return "/data/guide?" + new URLSearchParams({ edition, operation }) + "#contract";
}

export function parametersFor(read: Read, edition: Edition) {
  return read.added && edition === editions[0].revision
    ? [...read.parameters, ...read.added] : read.parameters;
}

export function inspectRead(read: Read, edition: Edition, season: string, format: string, probe: string) {
  const parameters = parametersFor(read, edition);
  const known = !probe.trim() || parameters.includes(probe.trim());
  const query = new URLSearchParams();
  let issue = "";
  if (!season && read.required?.includes("season")) {
    issue = "Enter a season to complete the download example.";
  } else if (season && !/^[1-9]\d{3}$/.test(season)) {
    issue = "Enter a four-digit year for this example.";
  } else if (read.formats && !read.formats.includes(format)) {
    issue = "Choose a listed format.";
  }
  if (season) query.set("season", season);
  if (read.formats) query.set("format", format);
  else query.set("limit", "3");
  return { known, parameters, issue, example: issue ? null : read.path + "?" + query };
}
