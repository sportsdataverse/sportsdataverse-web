import { datasets } from "./publicData.ts";

const pins = [
  "5a4a7473fce1c49d56382211c5955ad405f421d59869143b1d501e997e79223e",
  "a7a5b6607a256c84a324f819e4461248bdff90a78b1ddb675a5a117a9a94e74f",
  "ae89a6e51dec1817b41e457d02ffc4cfc26d25b411d318906c1ec5f39a6c5527",
];
export const lessons = pins.flatMap((hash) => {
  const release = datasets
    .find((d) => d.slug === "nba-schedule")
    ?.releases.find((r) => r.sha256 === hash);
  if (!release || release.sample.length !== 4) return [];
  const games = release.sample.map(
    ({
      game_date,
      home_display_name,
      away_display_name,
      home_score,
      away_score,
    }) => ({
      date: game_date,
      home: home_display_name,
      away: away_display_name,
      homePoints: home_score,
      awayPoints: away_score,
    }),
  );
  if (
    !games.every(
      (g) =>
        Number.isSafeInteger(g.homePoints) &&
        Number.isSafeInteger(g.awayPoints),
    )
  )
    return [];
  const margins = games.map((g) => Number(g.homePoints) - Number(g.awayPoints));
  return [
    {
      season: release.year,
      hash,
      games,
      wins: margins.filter((n) => n > 0).length,
      average: margins.reduce((a, b) => a + b, 0) / games.length,
    },
  ];
});
export const lessonLink = (hash: string) => "/workspace/course?release=" + hash;
export function grade(
  lesson: (typeof lessons)[number],
  wins: string,
  margin: string,
) {
  if (!/^[0-4]$/.test(wins) || !/^[-+]?\d{1,3}(\.\d{1,2})?$/.test(margin))
    return "Enter 0 to 4 wins and a signed average with up to two decimals.";
  if (Number(wins) !== lesson.wins)
    return "Review the win count. Count a home win only when home points exceed away points.";
  return Number(margin) === lesson.average
    ? "Both answers are correct."
    : "The win count is correct. Add the four signed margins and divide by four.";
}
