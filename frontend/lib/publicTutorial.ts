import { WP_SPORTS } from "../content/wp.ts";
import { archive, datasets } from "./publicData.ts";

const schedule = WP_SPORTS.find(s => s.key === "mbb")!.schedule;
export const fields = [schedule.date!, schedule.away, schedule.awayScore!, schedule.home, schedule.homeScore!];
export const dictionary = datasets.find(d => d.slug === "nba-schedule")!.definitions.filter(f => fields.includes(f.Field));
export const sampleSource = archive + "/releases/download/espn_mens_college_basketball_schedules/mbb_schedule_2025.csv";
// Public 2025 release, SHA-256 fd5e653f419033aafe7229bc6dbf5a5592e9b9ab99f62606555bb6436d6d3fff.
// First three records sorted by descending game_id, projected to the five public fields.
export const tutorialSample = [
  { game_date: "2025-02-24", away_display_name: "Stony Brook Seawolves", away_score: 49, home_display_name: "Hampton Pirates", home_score: 81 },
  { game_date: "2025-02-17", away_display_name: "Northern Iowa Panthers", away_score: 74, home_display_name: "Murray State Racers", home_score: 67 },
  { game_date: "2025-04-06", away_display_name: "Nebraska Cornhuskers", away_score: 77, home_display_name: "UCF Knights", home_score: 66 },
];

export function tutorialUrl(offset = 0) {
  const params = new URLSearchParams({
    season: "2025", select: fields.join(","), order: "-" + schedule.id,
    limit: String(tutorialSample.length), offset: String(offset),
  });
  return "https://data.sportsdataverse.org/v1/mbb/schedule?" + params;
}
const url = tutorialUrl();
export const examples = {
  curl: `curl -fsS -H "Authorization: Bearer $SDV_API_KEY" '${url}'`,
  R: `# Install once with install.packages("httr2")
library(httr2)
request("${url}") |>
  req_auth_bearer_token(Sys.getenv("SDV_API_KEY")) |>
  req_perform() |>
  resp_body_json() |>
  getElement("data")`,
  Python: `import json, os, urllib.request
request = urllib.request.Request(
    "${url}",
    headers={"Authorization": "Bearer " + os.environ["SDV_API_KEY"]},
)
with urllib.request.urlopen(request) as response:
    print(json.load(response)["data"])`,
  JavaScript: `const response = await fetch("${url}", {
  headers: { Authorization: "Bearer " + process.env.SDV_API_KEY }
});
if (!response.ok) throw Error("HTTP " + response.status);
console.log((await response.json()).data);`,
};
