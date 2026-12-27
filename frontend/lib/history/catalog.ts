export type Control = { label: string; initial?: string; options?: string[]; type?: "date" | "number" | "textarea" };
export type Definition = {
  title: string; description: string; fields: Record<string, Control>; developer?: boolean; feature?: string;
};
export const season: Control = { label: "Season", type: "number", initial: String(new Date().getUTCFullYear() - 1) };
export const catalog: Record<string, Definition> = {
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
