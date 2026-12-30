export const matchupStart = "/data/guide?team=BOS&opponent=MIA&season=2025#compare";

// The guide links to published surfaces only. A workspace link is a sign-in
// destination, never a claim about the visitor's account or a sales offer.
export function guideExamples(accounts: boolean, comparing = false) {
  const workspace = (name: string, workflow: string, path: string) => ({
    name, workflow, href: accounts ? "/workspace" + path : null,
    label: accounts ? "Check workspace access" : "Planned workspace access",
  });
  return [
    { name: "Game analysis", workflow: "Read a college football box score and follow win probability.",
      href: "https://gameonpaper.com/cfb", label: "Game on Paper" },
    { name: "Comparisons", workflow: "Compare two NBA teams in the same season with a local SQL query.",
      href: comparing ? "#compare" : matchupStart, label: "Choose teams" },
    workspace("Leaderboards", "Rank basketball players by points, rebounds or assists.", "#player-table"),
    workspace("Transfers", "Follow college basketball players between programs.", "/transfers"),
    workspace("Forecasts", "Inspect preseason win ranges alongside model assumptions.", "/projections"),
    workspace("AI and questions", "Review the filters proposed by Ask with evidence before running a query. It uses local rules.", ""),
    workspace("Live games", "Inspect the live feed and scoring corrections with eligible access.", "/live"),
    { name: "Charts", workflow: "Publish a public chart with SportsDataverse attribution.",
      href: "/data/embeds", label: "Public chart embeds" },
  ];
}
