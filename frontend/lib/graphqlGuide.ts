/**
 * The text and code of /api-docs/graphql. Every example here ran against the API's own server on recorded games, and
 * `firstAnswer` is what it sent back. Run them again before changing one. The numbers in `limits` are the
 * server's, not this site's: a change there has to be copied here.
 */

export const graphqlUrl = "https://data.sportsdataverse.org/v1/graphql";

/** The queries, on their own: the snippets below are built from them. */
export const queries = {
  first: `query TitleGame {
  game(league: CFB, id: "401677192") {
    homeTeamName homePoints
    awayTeamName awayPoints
    boxScore { teamName totalYards turnovers }
    plays(first: 2) { nodes { clock text epa } }
  }
}`,
  season: `query Season($after: String) {
  games(
    league: CFB
    filter: { season: { eq: 2024 }, completed: { eq: true } }
    orderBy: START_DATE_ASC
    first: 100
    after: $after
  ) {
    nodes { id week homeTeamName homePoints awayTeamName awayPoints }
    pageInfo { hasNextPage endCursor }
  }
}`,
  finder: `query FortyPointGames {
  gameFinder(
    league: WBB
    filter: { pts: { gte: 40 }, seasonFrom: 2020 }
    orderBy: PTS_DESC
    first: 10
  ) {
    count
    leaders { name games }
    nodes { date playerName pts opponentTeamAbbreviation won }
  }
}`,
  live: `subscription Watch($id: ID!, $after: ID, $revision: Int) {
  liveGame(league: NFL, gameId: $id, sincePlay: $after, sinceRevision: $revision) {
    reset
    sincePlay
    state { status period clock homeScore awayScore homeWp revision }
    plays { playId text epa }
  }
}`,
} as const;

const indent = (code: string, by: string) => code.replaceAll("\n", `\n${by}`);

export const pythonSetup = `import os
import requests

URL = "${graphqlUrl}"
HEADERS = {"Authorization": "Bearer " + os.environ["SDV_API_KEY"]}

def ask(query, **variables):
    reply = requests.post(URL, headers=HEADERS, timeout=60,
                          json={"query": query, "variables": variables})
    if not reply.ok:
        raise RuntimeError(f"{reply.status_code}: {reply.text}")
    body = reply.json()
    if "errors" in body:
        raise RuntimeError(body["errors"][0]["message"])
    return body["data"]`;

export const rSetup = `library(httr2)

ask <- function(query, ...) {
  body <- request("${graphqlUrl}") |>
    req_auth_bearer_token(Sys.getenv("SDV_API_KEY")) |>
    req_body_json(list(query = query, variables = if (...length()) list(...))) |>
    req_error(body = \\(resp) resp_body_string(resp)) |>
    req_perform() |>
    resp_body_json(simplifyVector = TRUE)
  if (!is.null(body$errors)) stop(body$errors$message[1])
  body$data
}`;

/** Language to code. curl sends the query in the URL, so nothing in it needs escaping. */
export const firstCode: Record<string, string> = {
  curl: `curl -sG ${graphqlUrl} \\
  -H "Authorization: Bearer $SDV_API_KEY" \\
  --data-urlencode query='${queries.first}'`,
  Python: `${pythonSetup}

game = ask("""
${queries.first}
""")["game"]
print(game["homeTeamName"], game["homePoints"])`,
  R: `${rSetup}

game <- ask('
${queries.first}
')$game
game$boxScore`,
};

export const seasonCode: Record<string, string> = {
  Python: `query = """
${queries.season}
"""

games, after = [], None
while True:
    page = ask(query, after=after)["games"]
    games += page["nodes"]
    if not page["pageInfo"]["hasNextPage"]:
        break
    after = page["pageInfo"]["endCursor"]
print(len(games))`,
  R: `query <- '
${queries.season}
'

pages <- list()
after <- NULL
repeat {
  page <- ask(query, after = after)$games
  pages[[length(pages) + 1]] <- page$nodes
  if (!page$pageInfo$hasNextPage) break
  after <- page$pageInfo$endCursor
}
games <- do.call(rbind, pages)
nrow(games)`,
};

export const liveCode: Record<string, string> = {
  curl: `curl -N ${graphqlUrl} \\
  -H "Authorization: Bearer $SDV_API_KEY" \\
  -H "Accept: text/event-stream" \\
  -H "Content-Type: application/json" \\
  -d '{"query": "subscription { liveGame(league: NFL, gameId: \\"GAME_ID\\") { state { clock homeScore awayScore } plays { text epa } } }"}'`,
  "Node.js": `import { createClient } from "graphql-sse";

const client = createClient({
  url: "${graphqlUrl}",
  headers: { Authorization: "Bearer " + process.env.SDV_API_KEY },
});
const query = \`
  ${indent(queries.live, "  ")}
\`;

const plays = new Map();
for await (const { data, errors } of client.iterate({ query, variables: { id: "GAME_ID" } })) {
  if (errors) throw new Error(errors[0].message);
  const { state, reset, sincePlay, plays: sent } = data.liveGame;
  if (reset || !sincePlay) plays.clear();
  for (const play of sent) plays.set(play.playId, play);
  console.log(state.clock, state.awayScore, state.homeScore, plays.size);
}`,
};

/** The answer to `queries.first`, as the API sent it. */
export const firstAnswer = `{
  "data": {
    "game": {
      "homeTeamName": "Notre Dame",
      "homePoints": 23,
      "awayTeamName": "Ohio State",
      "awayPoints": 34,
      "boxScore": [
        { "teamName": "Notre Dame Fighting Irish", "totalYards": 308, "turnovers": 0 },
        { "teamName": "Ohio State Buckeyes", "totalYards": 445, "turnovers": 1 }
      ],
      "plays": {
        "nodes": [
          {
            "clock": "15:00",
            "text": "Jayden Fielding kickoff for 65 yds for a touchback",
            "epa": 0.02633136510848999
          },
          {
            "clock": "14:55",
            "text": "Jeremiyah Love run for a loss of 1 yard to the ND 24",
            "epa": -1.0054917335510254
          }
        ]
      }
    }
  },
  "extensions": { "cost": { "rows": 5, "units": 1 } }
}`;

/** What to ask for: the football field first. Its basketball twin is the same name with `basketball` in front. */
export const fields: [string, string][] = [
  ["game", "One game, with its plays and box score"],
  ["games", "Games by season, team or date, and by week for football"],
  ["team", "One team, with its games and seasons"],
  ["player", "One player, with their seasons and games"],
  ["playerGames", "Player box score lines. Name a season, a game or a player"],
  ["playerSeasons", "Player totals by season"],
  ["teamSeasons", "Team ratings by season, with records for basketball"],
];

export const limits: [string, string][] = [
  ["Rows a query could read", "20,000. More on some keys"],
  ["Page size (first)", "500, or 1,000 on some keys. 100 if you leave it out"],
  ["Values a query could return (rows times fields)", "250,000"],
  ["Nesting", "8 levels"],
  ["Aliases", "20"],
  ["Length of a query", "2,000 tokens (names, numbers and brackets), and 100,000 bytes for the whole request"],
  ["Values in an “in” filter", "500"],
  ["Seasons of box score lines at once, with no game or player named", "2"],
  ["Database reads", "25 a query"],
  ["Time", "30 seconds a query, and 10 for any one read"],
  ["Live updates open at once", "4 an account. More on some keys"],
  ["Values in one live update", "15,000"],
];

export const errors: [string, string][] = [
  ["200 with errors", "The query ran but something in it failed, such as sorting on a number the league doesn’t have, or too many values in a filter. Always check for errors, even on a 200."],
  ["400", "The query was refused before it ran: a misspelled field, or over most of the limits above. The message says which."],
  ["401", "The key is missing, wrong or disabled."],
  ["403", "The key can’t use GraphQL, or the account has too many live updates open."],
  ["404", "Live updates only: there are none for that game, because it isn’t on or ended some days ago."],
  ["413", "The request is over 100,000 bytes."],
  ["429", "Too many requests at once, in the minute or in the month. Wait for the time in Retry-After."],
  ["503", "The query ran out of time, or the server is busy. Wait for the time in Retry-After, and ask for less if it happens again."],
];
