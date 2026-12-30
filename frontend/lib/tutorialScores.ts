import { tutorialSample, sampleSource } from "./publicTutorial.ts";
import { tutorialRelease } from "./firstProject.ts";
import { license } from "./publicData.ts";
import { csv } from "./workspaceQuery.ts";

type Game = (typeof tutorialSample)[number];

export function withOutcome(game: Game) {
  const valid = [game.home_score, game.away_score].every(n => Number.isSafeInteger(n) && n >= 0);
  const margin = valid ? game.home_score - game.away_score : null;
  const winner = margin === null ? null : margin === 0 ? "Tie"
    : margin > 0 ? game.home_display_name : game.away_display_name;
  return { ...game, "Home margin": margin, Winner: winner };
}

export const archivedGames = tutorialSample.map(withOutcome);

// This is the fixed three-game archive, independent of the fictional sandbox.
export const sampleCsv = csv(archivedGames.map(game => ({
  ...game, season: 2025, source: sampleSource, sha256: tutorialRelease,
  attribution: "ESPN via SportsDataverse", license,
})));
