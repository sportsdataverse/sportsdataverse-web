import type { tutorialSample } from "./publicTutorial.ts";

export const maxSample = 16000;
export function compareSample(text: string, sample: typeof tutorialSample) {
  if (text.length > maxSample) return "Use a shorter response (up to 16,000 characters).";
  let data: unknown;
  try {
    const parsed = JSON.parse(text);
    data = Array.isArray(parsed) ? parsed : parsed?.data;
  } catch {
    return "Paste valid JSON with double quotes.";
  }
  if (!Array.isArray(data) || data.length > 3) return "Use a JSON array of up to three games, alone or under data.";
  const positions = new Map<number, number>();
  const differences: string[] = [];
  data.forEach((row, i) => {
    const label = "Row " + (i + 1);
    if (!row || typeof row !== "object" || Array.isArray(row) ||
        ![row.game_date, row.home_display_name, row.away_display_name].every(s => typeof s === "string" && s.trim())) {
      differences.push(label + " needs the date and both team names as text.");
      return;
    }
    const index = sample.findIndex(g => g.game_date === row.game_date &&
      g.home_display_name === row.home_display_name && g.away_display_name === row.away_display_name);
    if (index < 0) {
      differences.push(label + " has no matching date and team pairing.");
      return;
    }
    if (positions.has(index)) {
      differences.push(label + " repeats row " + positions.get(index) + ".");
      return;
    }
    positions.set(index, i + 1);
    if (index !== i) differences.push(label + " matches archived row " + (index + 1) + " out of position.");
    const game = sample[index];
    for (const field of ["home_score", "away_score"] as const) {
      if (!Number.isSafeInteger(row[field]) || row[field] < 0) {
        differences.push(label + " needs a nonnegative integer for " + field + ".");
      } else if (row[field] !== game[field]) {
        differences.push(label + " differs on " + field + " (archive " + game[field] + ").");
      }
    }
  });
  sample.forEach((_, i) => {
    if (!positions.has(i)) differences.push("Archived row " + (i + 1) + " is missing.");
  });
  return { matches: positions.size, differences };
}
