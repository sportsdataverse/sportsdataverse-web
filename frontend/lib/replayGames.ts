export const replayIds = ["north", "east", "lake", "hill"] as const;
export type ReplayId = typeof replayIds[number];
export const replayGames = {
  north: ["North", "South", "Q1"],
  east: ["East", "West", "Q2"],
  lake: ["Lake", "River", "Q3"],
  hill: ["Hill", "Valley", "Q4"],
} as const;

export function replayName(id: ReplayId) {
  const [home, away] = replayGames[id];
  return home + " vs " + away;
}
