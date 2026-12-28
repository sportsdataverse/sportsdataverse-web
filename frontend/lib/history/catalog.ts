import { sportsCatalog } from "./sportsCatalog.ts";

export type Control = { label: string; initial?: string; options?: string[]; type?: "date" | "number" | "textarea" };
export type Definition = {
  title: string; description: string; fields: Record<string, Control>; lab?: boolean; settings?: boolean; developer?: boolean; feature?: string;
};
export const season: Control = { label: "Season", type: "number", initial: String(new Date().getUTCFullYear() - 1) };
const measures = ["adj_o", "adj_d", "raw_o", "raw_d", "pts_per36", "ast_per36", "reb_per36"];
export const catalog: Record<string, Definition> = {
  ...sportsCatalog,
  anomalies: {
    lab: true, developer: true, settings: true, title: "Statistical anomaly discovery",
    description: "Rank unusual performances by distance from the cohort mean. Supply one rate per observation, its number of attempts and a unique ID. Use null for an unknown rate and * for all positions.",
    fields: {
      metric: { label: "Rate", initial: "Points per possession" },
      competition: { label: "Competition", initial: "Bay" },
      position: { label: "Position", initial: "G" },
      from: { label: "Start date", type: "date", initial: "2025-01-01" },
      to: { label: "End date", type: "date", initial: "2025-01-31" },
      minimum: { label: "Minimum attempts", type: "number", initial: "30" },
      floor: { label: "Minimum observations (5 or more)", type: "number", initial: "8" },
      dataset: { label: "Historical observations (JSON)", type: "textarea", initial: JSON.stringify(
        [1, 1.1, 1.1, 1.2, 1.05, 1.15, 1.25, 2.9, null, 3.5].map((value, i) => ({
          id: "G" + (i + 1), competition: "Bay", position: "G", date: "2025-01-" + (10 + i), value, attempts: i === 9 ? 8 : 45,
        })), null, 2) },
    },
  },
  compatibility: {
    lab: true, developer: true, settings: true, title: "Teammate compatibility",
    description: "Separate inferred fit from observed scoring. Supply percentages from one basketball season and nonoverlapping five-player offensive stints with unique IDs. Rim and three-point shares use all attempts.",
    fields: {
      first: { label: "First player ID", initial: "A" },
      second: { label: "Second player ID", initial: "B" },
      dataset: { label: "Shot profiles and stints (JSON)", type: "textarea", initial: JSON.stringify({
        profiles: [
          { id: "A", rim: 20, threes: 50, assistRate: 32 },
          { id: "B", rim: 65, threes: 5, assistRate: 12 },
          { id: "C", rim: 30, threes: 32, assistRate: 20 },
        ],
        stints: [
          { id: "G1-1", players: ["A", "B", "D", "E", "F"], possessions: 30, points: 36 },
          { id: "G1-2", players: ["C", "B", "D", "E", "F"], possessions: 20, points: 21 },
          { id: "G2-1", players: ["B", "D", "E", "G", "A"], possessions: 10, points: 10 },
        ],
      }, null, 2) },
    },
  },
  replacements: {
    lab: true, developer: true, settings: true, title: "Replacement player finder",
    description: "Compare basketball candidates over the same minutes. Supply one competition and season, eligibility for each destination and a points-per-minute estimate. Use 0–100 for role percentages.",
    fields: {
      team: { label: "Destination team", initial: "Bay" },
      position: { label: "Required position", initial: "G" },
      minutes: { label: "Minutes to replace", type: "number", initial: "20" },
      dataset: { label: "Departing player and candidate pool (JSON)", type: "textarea", initial: JSON.stringify({
        departing: { id: "A", usage: 22, assists: 26, threes: 40, ppm: 0.5 },
        candidates: [
          { id: "B", usage: 21, assists: 27, threes: 42, ppm: 0.4, positions: ["G"], available: true, eligible: true, destinations: ["Bay", "Hill"] },
          { id: "C", usage: 22, assists: 26, threes: 40, ppm: 0.5, positions: ["G"], available: true, eligible: false, destinations: ["Bay"] },
          { id: "D", usage: 32, assists: 15, threes: 20, ppm: 0.55, positions: ["G", "F"], available: true, eligible: true, destinations: ["Bay"] },
        ],
      }, null, 2) },
    },
  },
  reliability: {
    lab: true, title: "Statistical reliability calculator",
    description: "Estimate a binary success rate with a two-sided Wilson interval. Pick a confidence level and target margin to see how many attempts would support that precision.",
    fields: {
      outcome: { label: "Binary outcome", options: ["Shot made", "Pass completed", "Game won", "Other success"] },
      successes: { label: "Successes", type: "number", initial: "50" },
      attempts: { label: "Attempts", type: "number", initial: "100" },
      confidence: { label: "Confidence (%)", options: ["95", "90", "99"] },
      margin: { label: "Target margin (0.1–25 percentage points)", initial: "5" },
    },
  },
  eras: {
    lab: true, title: "Era-adjusted statistics",
    description: "Track one player or team against each season’s league distribution. Include the selected ID among the peers and keep rate units consistent. Supply rule changes by first affected season.",
    fields: {
      league: { label: "League", initial: "Bay" },
      id: { label: "Player or team ID", initial: "Lake" },
      metric: { label: "Rate", initial: "Points per game" },
      from: { label: "First season", type: "number", initial: "2022" },
      to: { label: "Last season", type: "number", initial: "2024" },
      dataset: { label: "League rates and rule changes (JSON)", type: "textarea", initial: JSON.stringify({
        rates: ["Lake", "Valley", "Ridge", "Port", "Hill"].flatMap((id, i) =>
          [2022, 2023, 2024].map((season, j) => ({ id, league: "Bay", season, rate: [15, 18, 19][j] + (i ? [-5, -3, -2][j] + j * i : 0) }))),
        rules: [{ league: "Bay", season: 2023, change: "Shorter shot clock" }],
      }, null, 2) },
    },
  },
  development: {
    lab: true, title: "Player development curves",
    description: "Compare consecutive basketball seasons by age, year of experience or season. Enter one row per team stint with total points and games. Use null for unknown age or experience. Filters apply to both seasons after combining transfers.",
    fields: {
      competition: { label: "Competition", initial: "Bay" },
      group: { label: "Group by the later season’s", options: ["Season", "Age", "Experience"] },
      minGames: { label: "Minimum games", type: "number", initial: "5" },
      minMinutes: { label: "Minimum minutes", type: "number", initial: "100" },
      dataset: { label: "Player stints (JSON) · use stable player IDs", type: "textarea", initial: JSON.stringify([
        { player: "A", team: "Hill", competition: "Bay", season: 2022, age: 19, experience: 1, games: 20, minutes: 480, points: 240 },
        { player: "A", team: "Hill", competition: "Bay", season: 2023, age: 20, experience: 2, games: 8, minutes: 170, points: 96 },
        { player: "A", team: "Lake", competition: "Bay", season: 2023, age: 20, experience: 2, games: 12, minutes: 310, points: 204 },
        { player: "A", team: "Lake", competition: "Bay", season: 2024, age: 21, experience: 3, games: 20, minutes: 550, points: 330 },
        { player: "B", team: "Hill", competition: "Bay", season: 2023, age: null, experience: 2, games: 18, minutes: 410, points: 180 },
        { player: "B", team: "Hill", competition: "Bay", season: 2024, age: null, experience: 3, games: 22, minutes: 480, points: 209 },
      ], null, 2) },
    },
  },
  roles: {
    lab: true, title: "Basketball player roles",
    description: "See which players create shots, score or defend in a selected competition. Supply one row per player and season. Use percentages on a 0–100 scale and combined steals and blocks per 36 minutes.",
    fields: {
      competition: { label: "Competition", initial: "Bay" },
      season: { label: "Season", type: "number", initial: "2025" },
      minimum: { label: "Minimum minutes", type: "number", initial: "300" },
      dataset: { label: "Player seasons (JSON)", type: "textarea", initial: JSON.stringify([
        { player: "A", competition: "Bay", season: 2025, minutes: 900, usagePct: 23, assistPct: 31, threePct: 35, stocks36: 1.4 },
        { player: "B", competition: "Bay", season: 2025, minutes: 700, usagePct: 16, assistPct: 8, threePct: 41, stocks36: 1.2 },
        { player: "C", competition: "Bay", season: 2025, minutes: 60, usagePct: 29, assistPct: 14, threePct: 31, stocks36: 2.9 },
      ], null, 2) },
    },
  },
  simulation: {
    title: "Replay a season", developer: true,
    description: "Run 1,000 paired simulations with dated records you supply. The example is fictional. One division of 4–16 teams advances its top four by wins, then team ID. Change the semifinal seed order or lock an undecided game. No data API reads beyond account verification.",
    fields: {
      cutoff: { label: "Information cutoff (UTC)", initial: "2025-01-01T00:00:00Z" },
      seed: { label: "Seed", initial: "123", type: "number" },
      bracket: { label: "Semifinal seed order", options: ["1-4,2-3", "1-3,2-4", "1-2,3-4"] },
      locks: { label: "Locked regular season results (JSON)", initial: '[{"game":"g1","winner":"B"}]' },
      dataset: { label: "Versioned Elo ratings and schedule with UTC observation and first-available times", type: "textarea",
        initial: JSON.stringify({
          version: "example-1",
          ratings: ["A","B","C","D","E"].map((team, i) => ({ team, elo: 1600 - 50 * i,
            observed: "2024-12-01T00:00:00Z", available: "2024-12-02T00:00:00Z" })),
          games: [{ id: "g0", a: "A", b: "E", start: "2024-12-05T00:00:00Z", available: "2024-12-01T00:00:00Z",
            result: { winner: "E", observed: "2024-12-05T04:00:00Z", available: "2024-12-06T00:00:00Z" } },
            { id: "g1", a: "A", b: "B", start: "2025-01-02T00:00:00Z", available: "2024-12-01T00:00:00Z" },
            { id: "g2", a: "C", b: "D", start: "2025-01-03T00:00:00Z", available: "2024-12-01T00:00:00Z" }],
        }, null, 2) },
    },
  },
  continuity: {
    title: "Roster continuity and recruiting",
    description: "College basketball team histories use prior-season box minutes and observed starts. Add optional classifications by target season and athlete ID using your own cleared records. Leave the list empty for unclassified movement. Only past seasons are supported.",
    fields: {
      league: { label: "League", options: ["mbb", "wbb"] }, team: { label: "Team ID" },
      season: { ...season, label: "First comparison season" }, years: { label: "Seasons", options: ["1", "2", "3"] },
      classifications: { type: "textarea", initial: "[]", label: 'JSON array · {"season":2025,"id":"123","kind":"recruit","stars":4} · Other kinds are graduate, transfer in and transfer out (omit stars)' },
    },
  },
  coaches: {
    title: "College football coaching comparisons",
    description: "Compare exact coach names over up to three past seasons. Each team context adds recruiting, returning player production, pregame Elo and an opening-game timeout sample. Up to 34 dataset reads.",
    fields: { first: { label: "First coach" }, second: { label: "Second coach" },
      season: { ...season, label: "First season" }, years: { label: "Seasons", options: ["1", "2", "3"] } },
  },
  skills: {
    title: "Basketball skill profiles",
    description: "Explore one NBA game against other starters or reserves who played. A positive expected-minus-actual gap means the player fell short of the model. These are single-game comparisons.",
    fields: { game: { label: "Completed NBA game ID" }, athlete: { label: "Athlete ID" } },
  },
  ratings: {
    title: "Ratings and custom metrics",
    description: "Compare up to four IDs across three seasons. Select two compatible measures. Your metric is their weighted sum divided by the sum of absolute weights. The reference mean covers all qualifying records in each season.",
    fields: {
      source: { label: "Population", options: ["mbb teams", "wbb teams", "nba players", "wnba players"] },
      ids: { label: "Team or athlete IDs (up to four)" }, season: { ...season, label: "First season" }, years: { label: "Seasons", options: ["1", "2", "3"] },
      minimum: { label: "Minimum games", initial: "10", type: "number" },
      a: { label: "Measure A", options: measures }, wa: { label: "Weight A", initial: "1" },
      b: { label: "Measure B", options: measures, initial: "adj_d" }, wb: { label: "Weight B", initial: "-1" },
      x: { label: "Horizontal axis", options: ["Season", "A", "B", "Custom"] },
      y: { label: "Vertical axis", options: ["Custom", "A", "B"] },
    },
  },
  probability: {
    title: "Win probability replay",
    description: "Compare up to two finished NBA games. Dashed marks indicate missing model estimates. Only completed games can supply plays.",
    fields: { ids: { label: "Game IDs, separated by commas" } },
  },
  portal: {
    title: "Transfer timelines", feature: "transfer_portal",
    description: "Filter by the college name at entry or destination. A timeline uses one source and one player key. Events show when a change was observed. College basketball impact models stay separate.",
    fields: { league: { label: "Sport", options: ["mbb", "wbb", "cfb"] }, season, school: { label: "College name" } },
  },
  games: {
    title: "NBA game reports", feature: "game_reports",
    description: "Preview only until source rights are confirmed. NBA.com coverage includes game flow, shots and player matchups where recorded. Use team abbreviations and the schedule date. A missing report means no coverage for this game.",
    fields: {
      date: { label: "Game date", type: "date" }, team: { label: "Team", initial: "BOS" },
      opponent: { label: "Opponent", initial: "NYK" },
      table: { label: "Report", options: ["game_flow", "shots", "game_matchups"] },
    },
  },
};
