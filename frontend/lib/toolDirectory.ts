import { SITE } from "./metadata.ts";

export const tasks = ["Find data", "Check files", "Compare teams", "Learn", "Publish"] as const;
export const inputs = ["Public data", "Local files", "Practice data"] as const;
export const outputs = ["CSV", "SQL", "Report", "Chart", "Checklist", "Reference"] as const;
type Tool = {
  id: string; title: string; use: string; task: typeof tasks[number];
  input: typeof inputs[number]; results: (typeof outputs[number])[];
};

export const tools: Tool[] = [
  { id: "catalog", title: "Dataset catalog", use: "Find datasets by league and see which seasons are available.", task: "Find data", input: "Public data", results: ["Reference"] },
  { id: "availability", title: "Data availability", use: "Check coverage and identify gaps before choosing a season.", task: "Find data", input: "Public data", results: ["Report"] },
  { id: "releases", title: "Open releases", use: "Choose public packages and download season files.", task: "Find data", input: "Public data", results: ["CSV", "Reference"] },
  { id: "fields", title: "Field dictionary", use: "Compare column names and definitions across releases.", task: "Find data", input: "Public data", results: ["Reference"] },
  { id: "lookup", title: "Basketball lookup", use: "Find games, players and teams in the basketball archive.", task: "Find data", input: "Public data", results: ["CSV", "Report"] },
  { id: "quality", title: "Release quality", use: "Check a downloaded file against the published checksum.", task: "Check files", input: "Local files", results: ["Report"] },
  { id: "profile", title: "Inspect a CSV", use: "Locate missing values, duplicates and inconsistent types.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "reconcile", title: "Compare CSV versions", use: "Reconcile records by key and review changed fields.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "joins", title: "Plan a CSV join", use: "Estimate the size of a merge and identify risky keys.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "summarize", title: "Summarize a CSV", use: "Group local data by one or two fields and compare statistics.", task: "Check files", input: "Local files", results: ["CSV", "Chart"] },
  { id: "validate", title: "Validate a CSV", use: "Apply reusable checks and review errors in a delivery.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "merge", title: "Merge two CSVs", use: "Join local files on shared keys, inspect the preview and download chosen columns.", task: "Check files", input: "Local files", results: ["CSV"] },
  { id: "reshape", title: "Reshape a CSV", use: "Turn repeated columns into individual measurements and keep IDs.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "stack", title: "Stack two CSVs", use: "Append local deliveries by column name and review repeated rows.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "gaps", title: "Find missing dates", use: "Audit calendar gaps in a CSV by group and export dates for recovery.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "filter", title: "Filter CSV rows", use: "Combine conditions and download selected and excluded records.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "distribution", title: "Explore a CSV distribution", use: "Inspect numerical ranges and unusual values in a column.", task: "Check files", input: "Local files", results: ["CSV", "Chart", "Report"] },
  { id: "pivot", title: "Pivot a CSV", use: "Cross-tabulate local records and aggregate repeated pairs.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "dedupe", title: "Resolve duplicates", use: "Check repeated keys and select which CSV records to keep.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "drift", title: "Compare CSV schemas", use: "Compare columns, types, missing rates and key quality between deliveries.", task: "Check files", input: "Local files", results: ["CSV", "Report"] },
  { id: "matrix", title: "NBA matchup matrix", use: "Rank teams by matchup results and inspect each opponent pair.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "calendar", title: "NBA game calendar", use: "Explore archived scores by month and jump to a game day.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "trips", title: "Road trips and homestands", use: "Compare runs of home or away games on an NBA schedule.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "rematches", title: "NBA rematches", use: "Compare return games with previous meetings between two teams.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "history", title: "Standings history", use: "Follow a team's NBA rank over the course of a season.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "scoreboard", title: "Daily scoreboard", use: "Browse historical NBA results by game day.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "series", title: "Head-to-head history", use: "Review NBA meetings across seasons and follow the series record.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "margins", title: "Scoring margins", use: "Compare close NBA games and blowouts with your own cutoffs.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "form", title: "Rolling form", use: "Compare NBA results over consecutive windows of games.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "difficulty", title: "Schedule difficulty", use: "Compare NBA schedules using opponents’ results against other teams.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart", "Report"] },
  { id: "opponents", title: "Common opponents", use: "Compare two NBA teams against shared opponents.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart"] },
  { id: "splits", title: "Scoring splits", use: "Compare NBA results before and after a cutoff.", task: "Compare teams", input: "Public data", results: ["CSV", "Report"] },
  { id: "similar", title: "Similar teams", use: "Find NBA team profiles that match within or across seasons.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart"] },
  { id: "weights", title: "Custom rankings", use: "Rank NBA teams with your own metric weights.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart"] },
  { id: "workload", title: "API workload planner", use: "Compare job start times and find minute and monthly budget overruns.", task: "Learn", input: "Practice data", results: ["CSV", "Chart", "Report"] },
  { id: "budget", title: "API job budget", use: "Compare monthly quota and rate limits for recurring API jobs.", task: "Learn", input: "Practice data", results: ["CSV", "Chart"] },
  { id: "standings", title: "Historical standings", use: "Reconstruct NBA records through a specific date.", task: "Compare teams", input: "Public data", results: ["CSV", "Report"] },
  { id: "streaks", title: "Team streaks", use: "Find consecutive NBA wins and losses.", task: "Compare teams", input: "Public data", results: ["CSV", "Report"] },
  { id: "rest", title: "Rest and workload", use: "Compare NBA outcomes by days off and schedule density.", task: "Compare teams", input: "Public data", results: ["CSV", "Report"] },
  { id: "benchmarks", title: "Team benchmarks", use: "Rank NBA teams on one metric and inspect the median.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart"] },
  { id: "movers", title: "Season changes", use: "Compare NBA ranks and values across adjacent years.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart"] },
  { id: "relationships", title: "Metric relationships", use: "Explore correlations between NBA team statistics.", task: "Compare teams", input: "Public data", results: ["CSV", "Chart"] },
  { id: "rosters", title: "Roster comparison", use: "Compare NBA and college basketball roster names within a league.", task: "Compare teams", input: "Public data", results: ["CSV", "Report"] },
  { id: "guide", title: "Product guide", use: "Choose a platform and build a matchup checklist.", task: "Learn", input: "Public data", results: ["Checklist", "Reference"] },
  { id: "tutorial", title: "API tutorial", use: "Walk through a historical request with an example response.", task: "Learn", input: "Practice data", results: ["Reference"] },
  { id: "practice", title: "Pagination practice", use: "Recover gaps and budget API calls on fictional scores.", task: "Learn", input: "Practice data", results: ["CSV", "Report"] },
  { id: "models", title: "Field goal model", use: "Evaluate college football model performance by season.", task: "Learn", input: "Public data", results: ["Report"] },
  { id: "recipes", title: "SQL recipes", use: "Choose a worked NBA example and review its expected answer.", task: "Learn", input: "Public data", results: ["SQL"] },
  { id: "sql", title: "SQL explorer", use: "Query NBA season files in your browser with DuckDB.", task: "Learn", input: "Public data", results: ["SQL"] },
  { id: "research", title: "Research planner", use: "Track an NBA study and export a source-linked brief.", task: "Publish", input: "Public data", results: ["Checklist", "Report"] },
  { id: "embeds", title: "Chart embeds", use: "Add a sourced chart to a website or article.", task: "Publish", input: "Public data", results: ["Chart"] },
];

export const starters = [
  { name: "Check a delivery", ids: ["quality", "profile", "validate", "reconcile", "joins", "merge", "summarize"] },
  { name: "Study a team", ids: ["standings", "rest", "streaks", "benchmarks", "research"] },
  { name: "Compare peers", ids: ["similar", "opponents", "splits", "weights", "relationships"] },
  { name: "Plan an API job", ids: ["catalog", "fields", "tutorial", "practice", "budget", "workload"] },
  { name: "Prepare a season file", ids: ["profile", "reshape", "stack", "gaps", "validate", "summarize"] },
  { name: "Preview a matchup", ids: ["series", "form", "difficulty", "margins", "opponents", "research"] },
  { name: "Review a game day", ids: ["scoreboard", "rematches", "trips", "history", "standings"] },
  { name: "Compare deliveries", ids: ["drift", "dedupe", "reconcile", "stack", "pivot"] },
  { name: "Explore a sample", ids: ["profile", "filter", "distribution", "summarize"] },
  { name: "Review a month", ids: ["calendar", "scoreboard", "matrix", "series"] },
  { name: "Learn SQL", ids: ["releases", "fields", "recipes", "sql"] },
];

export const byId = new Map(tools.map(t => [t.id, t]));

export function findTools(query: string, task: string, input: string, result: string) {
  const words = query.toLowerCase().trim().split(/\s+/);
  return tools.filter(t => {
    if ((task && task !== t.task) || (input && input !== t.input) || (result && !t.results.some(r => r === result))) return false;
    const text = [t.id, t.title, t.use, t.task, t.input, ...t.results].join(" ").toLowerCase();
    return words.every(word => text.includes(word));
  });
}

// No saved state or arbitrary URLs belong in a shared link.
export function readKit(value: string | string[] | undefined) {
  if (value === undefined || value === "") return [];
  if (typeof value !== "string" || value.length > 512) return null;
  const ids = value.split(",");
  return ids.every(id => byId.has(id)) && new Set(ids).size === ids.length ? ids : null;
}

export function kitLink(ids: string[]) {
  return "/data/tools?kit=" + ids.join(",") + "#toolkit";
}

export function kitNotes(ids: string[]) {
  return ["# SportsDataverse toolkit", "", ...ids.map((id, i) => {
    const tool = byId.get(id)!;
    return (i + 1) + ". [" + tool.title + "](" + SITE + "/data/" + id + ") — " + tool.use;
  }), "", "Reopen this toolkit at " + SITE + kitLink(ids), ""].join("\n");
}

export type Progress = { ids: string[]; done: string[] };

export function projectFile({ ids, done }: Progress) {
  return JSON.stringify({ version: 1, ids, done }, null, 2);
}

function validList(ids: unknown): ids is string[] {
  return Array.isArray(ids) && ids.length <= tools.length &&
    ids.every(id => typeof id === "string" && byId.has(id)) && new Set(ids).size === ids.length;
}

export function parseProject(raw: string): Progress | null {
  if (raw.length > 8192) return null;
  // The original local slot was a comma-separated list of tool IDs.
  const legacy = readKit(raw);
  if (legacy?.length) return { ids: legacy, done: [] };
  try {
    const p: unknown = JSON.parse(raw);
    if (!p || typeof p !== "object" || !("version" in p) || p.version !== 1 ||
      !("ids" in p) || !("done" in p) || !validList(p.ids) || !validList(p.done)) return null;
    const { ids, done } = p;
    return ids.length && done.every(id => ids.includes(id)) ? { ids, done } : null;
  } catch {
    return null;
  }
}

export function changeSteps(project: Progress, ids: string[]): Progress {
  return { ids, done: project.done.filter(id => ids.includes(id)) };
}
