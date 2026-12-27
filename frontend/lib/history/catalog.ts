export type Control = { label: string; initial?: string; options?: string[]; type?: "date" | "number" | "textarea" };
export type Definition = {
  title: string; description: string; fields: Record<string, Control>; developer?: boolean; feature?: string;
};
export const season: Control = { label: "Season", type: "number", initial: String(new Date().getUTCFullYear() - 1) };
export const catalog: Record<string, Definition> = {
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
