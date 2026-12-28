import type { Control, Definition } from "./catalog.ts";

const exampleGames = [
 ["Bay","Lake",64,60],["Glen","Lake",64,68],["Bay","Glen",75,72],["Lake","Bay",81,67],["Bay","Lake",82,80],
].map(([home,away,a,b],i)=>({game:"G"+(i+1),source:"Demo box scores",revision:1,status:"Final",home,away,
 date:"2025-02-0"+(i+1),available:"2025-02-0"+(i+1),score:[a,b]}));

const records = (label: string, value: unknown): Control => ({
  label, type: "textarea", initial: JSON.stringify(value, null, 2),
});

const contextGames = records("One team’s completed games (JSON) · team margin and 0–100 opponent strength",
  Array.from({ length: 8 }, (_, i) => ({
    game: "G" + (i + 1), opponent: i % 2 ? "Lake" : "Glen", date: "2025-01-0" + (i + 1),
    venue: i === 7 ? "Neutral" : i % 2 ? "Home" : "Away", margin: i === 7 ? 18 : i % 2 ? 6 : 2,
    strength: i % 2 ? 62 : 65, restHours: 21, travelKm: i % 2 ? 180 : 200,
  })));

export const sportsCatalog = {
  drives: {
    lab: true, title: "Drive builder",
    description: "Find completed football drives by their first snap. Enter * for any offense or period. Margin is from the offense’s perspective.",
    fields: {
      offense: { label: "Offense", initial: "*" },
      period: { label: "Period (5+ for overtime)", initial: "*" },
      minYards: { label: "Yards to goal from", initial: "0", type: "number" },
      maxYards: { label: "Yards to goal to", initial: "100", type: "number" },
      minSeconds: { label: "Seconds left from", initial: "0", type: "number" },
      maxSeconds: { label: "Seconds left to", initial: "900", type: "number" },
      minMargin: { label: "Margin from", initial: "-200", type: "number" },
      maxMargin: { label: "Margin to", initial: "200", type: "number" },
      dataset: records("Drives and ordered snaps (JSON)", [
        { game: "G1", drive: "D1", offense: "Harbor", complete: true, result: "Touchdown", snaps: [
          { id: "p1", order: 1, period: 1, seconds: 6, margin: -3, yardsToGoal: 20, play: "Holding penalty" },
          { id: "p2", order: 2, period: 2, seconds: 900, margin: -3, yardsToGoal: 30, play: "Touchdown pass" },
        ] },
        { game: "G2", drive: "D1", offense: "Valley", complete: true, result: "Field goal", snaps: [
          { id: "p1", order: 1, period: 5, seconds: 116, margin: 0, yardsToGoal: 26, play: "Kick good" },
        ] },
      ]),
    },
  },
  tendencies: {
    lab: true, title: "Play-calling tendencies",
    description: "Compare dropbacks to designed runs in matching situations. Use * for all personnel groups or opponents. Unclassified snaps stay outside the pass rate.",
    fields: {
      personnel: { label: "Personnel", initial: "*" },
      opponent: { label: "Opponent", initial: "*" },
      down: { label: "Down", options: ["*", "1", "2", "3", "4"] },
      minDistance: { label: "Minimum yards needed", initial: "0", type: "number" },
      maxDistance: { label: "Maximum yards needed", initial: "100", type: "number" },
      state: { label: "Score state", options: ["*", "Leading", "Tied", "Trailing"] },
      dataset: records("Snaps (JSON)", Array.from({ length: 12 }, (_, i) => ({
        game: "G1", id: "S" + i, opponent: "Valley", down: 2, distance: 6,
        personnel: i < 5 ? "12" : "11", margin: -7,
        call: i < 6 ? "dropback" : i < 10 ? "run" : "unknown",
      }))),
    },
  },
  championship: {
    lab: true, developer: true, feature: "bulk_export", title: "Conference championship paths",
    description: "Use a single round-robin season. The top two by wins qualify. Head-to-head decides a two-team cutoff tie. Larger cutoff ties stay unresolved. Paste a saved scenario into the box to reopen it.",
    fields: {
      dataset: records("Scenario (JSON) · result is a score pair, selected winner or null for undecided", {
        conference: "Bay League", season: 2025, rules: "round-robin-v1",
        games: [
          { a: "Bay", b: "Glen", result: [21, 14] }, { a: "Glen", b: "Vale", result: [10, 3] },
          { a: "Vale", b: "Bay", result: [17, 14] }, { a: "Hill", b: "Bay", result: null },
          { a: "Hill", b: "Vale", result: null }, { a: "Hill", b: "Glen", result: null },
        ],
      }),
    },
  },
  quality: {
    lab: true, title: "Shot quality",
    description: "Compare outcomes and expected points using supplied make probabilities. Use a 94 × 50 ft court with x along the length and y across the width. Right-basket attempts rotate to the left.",
    fields: {
      model: { label: "Model version", initial: "example-v1" },
      dataset: records("Attempts with game-unique IDs and location in feet or null (JSON)", [
        { id: "s1", game: "G1", basket: "left", location: [28, 17], value: 3, made: true, probability: 0.4 },
        { id: "s2", game: "G1", basket: "right", location: [66, 33], value: 3, made: false, probability: 0.3 },
        { id: "s3", game: "G1", basket: "left", location: [19, 4], value: 3, made: true, probability: 0.5 },
        { id: "s4", game: "G1", basket: "left", location: null, value: 3, made: false, probability: 0.4 },
      ]),
    },
  },
  possessions: {
    lab: true, title: "Possession chains",
    description: "Reconcile a completed basketball game from the opening team. Each event identifies the acting team. Use two+1 or three+1 for continuation plays. Mark the last free throw as last-ft or miss-last-ft.",
    fields: {
      dataset: records("Final game (JSON) · event types include miss, rebound, foul, two, three, turnover, ft, miss-ft and end", {
        game: "G1", final: true, opening: "Bay", other: "Hill", score: [3, 2],
        events: [
          { id: "a", team: "Bay", kind: "miss" }, { id: "b", team: "Bay", kind: "rebound" },
          { id: "c", team: "Bay", kind: "two+1" }, { id: "d", team: "Hill", kind: "foul" },
          { id: "e", team: "Bay", kind: "last-ft" }, { id: "f", team: "Hill", kind: "miss" },
          { id: "g", team: "Bay", kind: "rebound" }, { id: "h", team: "Bay", kind: "turnover" },
          { id: "i", team: "Hill", kind: "two" },
        ],
      }),
    },
  },
  similarGames: {
    lab: true, title: "Game similarity",
    description: "Compare regulation football game states using offense-relative margin, game clock and field position. Supply one snapshot per game within a single competition. Lower distances are closer.",
    fields: {
      reference: { label: "Reference game", initial: "G1" },
      marginWeight: { label: "Margin weight (0–100)", initial: "3", type: "number" },
      clockWeight: { label: "Clock weight (0–100)", initial: "2", type: "number" },
      fieldWeight: { label: "Field weight (0–100)", initial: "1", type: "number" },
      dataset: records("Completed games, seconds remaining in regulation and offense outcomes (JSON)", [
        { game: "G1", league: "NFL", secondsLeft: 220, margin: -7, yardsToGoal: 35, outcome: "loss" },
        { game: "G2", league: "NFL", secondsLeft: 115, margin: -7, yardsToGoal: 38, outcome: "win" },
        { game: "G3", league: "NFL", secondsLeft: 220, margin: -7, yardsToGoal: 35, outcome: "win" },
        { game: "G4", league: "NFL", secondsLeft: 115, margin: -7, yardsToGoal: 38, outcome: "loss" },
      ]),
    },
  },
  fantasy: {
    lab: true, title: "Fantasy football lineups",
    description: "Choose a scoring preset and compare your starters against the best projected lineup with the same positions. This private preview keeps no saved league. Standard slots only, without flex, kickers or defenses.",
    fields: {
      week: { label: "Week", initial: "1", type: "number" },
      preset: { label: "Points per reception", options: ["Standard", "Half PPR", "PPR"] },
      passingTD: { label: "Points per passing TD", options: ["4", "6"] },
      dataset: records("Roster", [
        { id: 1, name: "Sample QB", position: "QB", starter: true, passing: 250, passTD: 2, interceptions: 1, scrimmage: 0, touchdowns: 0, catches: 0 },
        { id: 2, name: "Sample WR", position: "WR", starter: true, passing: 0, passTD: 0, interceptions: 0, scrimmage: 75, touchdowns: 0, catches: 6 },
        { id: 3, name: "Bench WR", position: "WR", starter: false, passing: 0, passTD: 0, interceptions: 0, scrimmage: 45, touchdowns: 1, catches: 2 },
      ]),
    },
  },
  travel: {
    lab: true, title: "Schedule, travel and rest",
    description: "Explore a single team’s itinerary. Use UTC timestamps, IANA time zones and latitude/longitude or null. For a postponement, set replacement to the new tip time or leave it null until known. End times refer to actual finishes.",
    fields: {
      team: { label: "Team", initial: "Harbor" },
      dataset: records("Games with opponent strength on a common 0–100 scale (JSON)", [
        { game: "G1", opponent: "Lake", strength: 68, venue: "Home", zone: "America/New_York", location: [40.75, -73.99],
          tip: "2025-03-09T00:00:00Z", end: "2025-03-09T02:00:00Z", postponed: false, replacement: null },
        { game: "G2", opponent: "Bay", strength: 81, venue: "Neutral", zone: "America/New_York", location: [42.37, -71.06],
          tip: "2025-03-09T23:00:00Z", end: "2025-03-10T01:00:00Z", postponed: false, replacement: null },
        { game: "G3", opponent: "Hill", strength: null, venue: "Away", zone: "America/Chicago", location: [41.88, -87.67],
          tip: "2025-03-09T22:00:00Z", end: null, postponed: true, replacement: "2025-03-12T01:00:00Z" },
      ]),
    },
  },
  resume: {
    lab: true, developer: true, feature: "bulk_export", title: "Tournament résumé simulator",
    description: "Explore basketball results using the venue-v1 pilot rules. Group cutoffs by opponent rank are 30, 75, 160 at home, 50, 100, 200 at neutral sites and 75, 135, 240 away. Higher ranks fall in group four. These illustrative groups are not official selection predictions.",
    fields: {
      season: { label: "Season", initial: "2025", type: "number" },
      dataset: records("Original games (JSON) · rank 1 is strongest", [
        { game: "G1", opponent: "Hill", rank: 50, venue: "Home", result: "Loss" },
        { game: "G2", opponent: "Lake", rank: 120, venue: "Away", result: "Win" },
        { game: "G3", opponent: "Bay", rank: 241, venue: "Neutral", result: "Loss" },
      ]),
      changes: records("What-if changes (JSON) · specify a game and change its result, venue or both", [
        { game: "G1", result: "Win", venue: "Neutral" },
      ]),
    },
  },
  backtest: {
    lab: true, developer: true, feature: "bulk_export", title: "Prediction backtesting",
    description: "Evaluate archived model and baseline predictions for one held-out season. Use UTC times, pregame cutoffs and final outcomes. Supply the last training season for the named model. SDV cannot verify training provenance.",
    fields: {
      model: { label: "Model version", initial: "win-v1" },
      trained: { label: "Last training season", initial: "2024", type: "number" },
      season: { label: "Held-out season", initial: "2025", type: "number" },
      target: { label: "Target", options: ["Probability", "Score", "Rank", "Custom"] },
      conference: { label: "Conference (* for all)", initial: "*" },
      opponent: { label: "Opponent (* for all)", initial: "*" },
      dataset: records("Prediction archive (JSON) · omit interval if unavailable", [
        { id: "g1", season: 2025, conference: "East", opponent: "Lake", actual: 1, start: "2025-03-01T18:00:00Z", cutoff: "2025-03-01T17:00:00Z",
          revisions: [
            { at: "2025-03-01T15:00:00Z", estimate: 0.8, baseline: 0.5, interval: [0,1] },
            { at: "2025-03-01T17:20:00Z", estimate: 1, baseline: 1 },
          ] },
        { id: "g2", season: 2025, conference: "West", opponent: "Bay", actual: 0, start: "2025-03-08T19:00:00Z", cutoff: "2025-03-08T17:00:00Z",
          revisions: [{ at: "2025-03-08T12:00:00Z", estimate: 0.4, baseline: 0.5, interval: [0.2,0.7] }] },
      ]),
    },
  },
  power: {
    lab: true, settings: true, title: "Power rankings",
    description: "Supply season games from oldest to newest. Use point-scale opponent, preseason, returning production and conference adjustments. Weights are percentages. Home advantage is subtracted at home and added away.",
    fields: {
      season: { label: "Season", initial: "2025", type: "number" },
      offense: { label: "Offense %", initial: "100", type: "number" },
      defense: { label: "Defense %", initial: "100", type: "number" },
      schedule: { label: "Schedule %", initial: "50", type: "number" },
      recency: { label: "Latest half adjustment %", initial: "25", type: "number" },
      home: { label: "Home advantage (points)", initial: "3", type: "number" },
      cap: { label: "Margin cap", initial: "24", type: "number" },
      preseason: { label: "Preseason %", initial: "10", type: "number" },
      returning: { label: "Returning production %", initial: "10", type: "number" },
      conference: { label: "Conference strength %", initial: "25", type: "number" },
      garbage: { label: "Garbage-time points", options: ["Remove", "Keep"] },
      dataset: records("Season team records (JSON) · include late points for both sides", [
        { season: 2025, team: "Bay", prior: 1, returning: 0, conference: 2, games: [
          { id: "g1", scored: 35, allowed: 10, lateFor: 7, lateAgainst: 0, opponentStrength: -3, venue: "Home" },
          { id: "g2", scored: 21, allowed: 28, lateFor: 0, lateAgainst: 0, opponentStrength: 7, venue: "Away" },
        ] },
        { season: 2025, team: "Lake", prior: -2, returning: 3, conference: 0, games: [
          { id: "g3", scored: 27, allowed: 21, lateFor: 0, lateAgainst: 0, opponentStrength: 4, venue: "Neutral" },
        ] },
      ]),
    },
  },
  benchmarks: {
    lab: true, settings: true, title: "Player and team benchmarks",
    description: "Compare one reported metric across a season cohort. Use * for any category. For teams with null age, position and role, use the full age range and * for both position and role. Higher values earn higher percentiles.",
    fields: {
      metric: { label: "Metric", initial: "Points per game" },
      kind: { label: "Group", options: ["Player", "Team"] },
      season: { label: "Season", initial: "2025", type: "number" },
      position: { label: "Position", initial: "Guard" },
      role: { label: "Role", initial: "*" },
      competition: { label: "Competition", initial: "*" },
      conference: { label: "Conference", initial: "*" },
      minAge: { label: "Age from", initial: "0", type: "number" },
      maxAge: { label: "Age to", initial: "100", type: "number" },
      minMinutes: { label: "Minimum minutes", initial: "100", type: "number" },
      dataset: records("One row per entity and season (JSON)", [
        { id: "A", kind: "Player", season: 2025, age: 21, position: "Guard", role: "Starter", competition: "College", conference: "East", minutes: 650, value: 12 },
        { id: "B", kind: "Player", season: 2025, age: 22, position: "Guard", role: "Starter", competition: "College", conference: "West", minutes: 610, value: 12 },
        { id: "C", kind: "Player", season: 2025, age: 20, position: "Guard", role: "Bench", competition: "College", conference: "East", minutes: 125, value: 6 },
        { id: "D", kind: "Player", season: 2025, age: 20, position: "Center", role: "Bench", competition: "College", conference: "West", minutes: 250, value: 7 },
      ]),
    },
  },
  handover: {
    lab: true, title: "Coaching changes",
    description: "Compare the same number of scheduled slots before and after a documented change. Games on the handover date belong to the new appointment. Only mark a handover verified after checking your source.",
    fields: {
      appointment: { label: "New coach", initial: "Example coach" },
      handover: { label: "First day in charge", type: "date", initial: "2025-01-06" },
      verified: { label: "Source status", options: ["Verified", "Unverified"] },
      source: { label: "Evidence reference", initial: "Example team announcement" },
      tenure: { label: "Appointment", options: ["Interim", "Permanent"] },
      window: { label: "Games on each side (1–50)", type: "number", initial: "3" },
      dataset: contextGames,
    },
  },
  homeCourt: {
    lab: true, title: "Home advantage",
    description: "Compare home and away results for one team in matching opponent, travel and rest bands. Pair games oldest first within each band without reusing a game. Neutral sites stay separate.",
    fields: {
      strength: { label: "Strength band width (points)", initial: "10", type: "number" },
      travel: { label: "Travel band width (km)", initial: "250", type: "number" },
      rest: { label: "Rest band width (hours)", initial: "24", type: "number" },
      dataset: contextGames,
    },
  },
  competitive: {
    lab: true, settings: true, title: "Garbage-time adjustments",
    description: "Keep all earlier plays. Inside the final window, including its first second, require an absolute margin at or below the cap and a win probability within the inclusive range. A missing required probability is unknown.",
    fields: {
      clock: { label: "Final seconds (0–3600)", type: "number", initial: "300" },
      cap: { label: "Maximum margin", type: "number", initial: "10" },
      low: { label: "Minimum win %", type: "number", initial: "5" },
      high: { label: "Maximum win %", type: "number", initial: "95" },
      dataset: records("Plays with pre-play margin, game seconds left, win % and points scored (JSON)", [
        { game: "G1", id: "p1", margin: 13, seconds: 301, winPct: null, points: 0 },
        { game: "G1", id: "p2", margin: -10, seconds: 300, winPct: 5, points: 3 },
        { game: "G1", id: "p3", margin: 11, seconds: 280, winPct: 85, points: 2 },
        { game: "G1", id: "p4", margin: 8, seconds: 45, winPct: null, points: 1 },
      ]),
    },
  },
  storylines: {
    title: "Weekly storylines", lab: true,
    description: "Find streak changes, records and scoring highs in a completed seven-day window. Supply earlier games for context. Use a later revision date to pick up corrections.",
    fields: {
      followed: { label: "Followed teams, comma separated", initial: "Bay, Lake" },
      end: { label: "Week ending", type: "date", initial: "2025-02-07" },
      asOf: { label: "Include revisions through", type: "date", initial: "2025-02-08" },
      dataset: records("Versioned scores in home, away order (JSON)", [...exampleGames,
        { ...exampleGames[4], revision: 2, available: "2025-02-08", score: [79, 80] }]),
    },
  },
  mediaGuide: {
    lab: true, developer: true, title: "Media guide",
    description: "Compile two checked rosters and season results into an editable guide. Inspect the original records through the dated source index. Only include information cleared for your audience.",
    fields: {
      team: { label: "First team", initial: "Bay" }, opponent: { label: "Second team", initial: "Lake" },
      start: { label: "Season start", type: "date", initial: "2025-01-01" },
      cutoff: { label: "Through", type: "date", initial: "2025-02-05" },
      dataset: records("Checked rosters and game archive (JSON)", {games: exampleGames, rosters: ["Bay","Lake"].map((team,i)=>({
        team, checked:"2025-02-04",source:team+" directory",players:[{id:"P"+(i+1),name:i?"Jamie Finch":"Sam Green",position:"G"}],
      }))}),
    },
  },
  gameNotes: {
    title: "Game notes", lab: true, developer: true,
    description: "Prepare a dated briefing from versioned results. Include an optional model projection for the next meeting. Scores use home then away order.",
    fields: {
      team: { label: "First team", initial: "Bay" },
      opponent: { label: "Second team", initial: "Lake" },
      cutoff: { label: "As of", type: "date", initial: "2025-02-05" },
      dataset: records("Game archive and forecast (JSON)", { games: exampleGames,
        projection: { team: "Bay", opponent: "Lake", model: "Demo v1", published: "2025-02-05", event: "2025-02-08", winPct: 57 } }),
    },
  },
  meetings: {
    lab: true, title: "Matchup history",
    description: "Read wins, ties, scoring margins and rest differences from the first team’s perspective. Use one fixture ID for a postponement and its replacement. Final dates through the cutoff are included.",
    fields: {
      team: { label: "First team", initial: "Bay" },
      opponent: { label: "Second team", initial: "Lake" },
      cutoff: { label: "Through", type: "date", initial: "2025-02-28" },
      dataset: records("Meetings (JSON) · scores and rest hours in home, away order", [
        { fixture: "F1", game: "G1", date: "2025-01-05", home: "Bay", away: "Lake", status: "Postponed" },
        { fixture: "F1", game: "G2", date: "2025-01-10", home: "Bay", away: "Lake", status: "Final", score: [24, 20], rest: [72, 60] },
        { fixture: "F2", game: "G3", date: "2025-02-28", home: "Lake", away: "Bay", status: "Final", score: [17, 17], rest: [90, 96] },
        { fixture: "F3", game: "G4", date: "2025-03-15", home: "Lake", away: "Bay", status: "Final", score: [28, 10], rest: [48, 52] },
      ]),
    },
  },
  factCheck: {
    lab: true, settings: true, title: "Statistical fact checker",
    description: "Check a first-since claim. Use the pattern “Bay first 30+ points since 2022” with a single-word statistic. Review the parsed filters, then select Check claim. The stated season is included.",
    fields: {
      claim: { label: "Claim", initial: "Bay first 30+ points since 2022" },
      game: { label: "Claimed game ID", initial: "G4" },
      action: { label: "Action", options: ["Preview query", "Check claim"] },
      dataset: records("One team and statistic (JSON) · list only seasons with complete coverage through the claimed date", {
        team: "Bay", statistic: "points", complete: [2022, 2023, 2024, 2025],
        games: [
          { id: "G1", date: "2022-11-06", season: 2022, value: 30 },
          { id: "G2", date: "2023-11-04", season: 2023, value: 28 },
          { id: "G3", date: "2024-11-02", season: 2024, value: 21 },
          { id: "G4", date: "2025-01-16", season: 2025, value: 32 },
        ],
      }),
    },
  },
} satisfies Record<string, Definition>;
