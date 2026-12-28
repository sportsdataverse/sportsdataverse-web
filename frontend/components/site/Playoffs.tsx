"use client";
import { playoffOdds } from "@lib/playoffs";
import type { League } from "@lib/leagueImport";
import FantasyScenario from "./FantasyScenario";
import ResultTable from "./ResultTable";
import HistoryPlot from "./HistoryPlot";

export default function Playoffs({ league }: { league: League }) {
  const pairs = league.teams
    .slice(0, Math.floor(league.teams.length / 2))
    .map((t, i) => ({
      a: t.id,
      b: league.teams[league.teams.length - 1 - i].id,
    }));
  return (
    <FantasyScenario
      title="Fantasy playoff probabilities"
      name="Playoff"
      action="Simulate playoffs"
      example={{
        berths: pairs.length,
        seed: 42,
        tiebreak: "points",
        deviation: 10,
        games: pairs.flatMap((p) => [
          { ...p, state: "final", week: 1, scoreA: 90, scoreB: 90 },
          { ...p, state: "projected", week: 2, scoreA: 110, scoreB: 100 },
        ]),
      }}
      instructions="Include the entire season. Use final or locked for fixed scores. Projected scores get independent normal variation with the chosen standard deviation. Rank by total wins, counting ties as half. Choose points to break ties by total scoring then team ID or id for team ID alone. Omit byes."
      help="Check weeks 1–52, one game per team per week, IDs, berths, deviation, integer seed and tiebreak."
      calculate={(q) => playoffOdds(league, q)}
    >
      {({ runs, teams, impact }) => (
        <>
          <p>
            Qualification frequencies across {runs} simulations. Zero and 100%
            are sample outcomes, not mathematical guarantees.
          </p>
          <HistoryPlot
            plot={{
              label: "Chance of qualifying",
              x: "Team number",
              y: "Probability (%)",
              probability: true,
              points: teams.map((t, i) => ({
                name: t.id,
                x: i + 1,
                y: t.probability * 100,
              })),
            }}
          />
          <ResultTable
            rows={teams.map((t, i) => ({
              Number: i + 1,
              Team: t.id,
              Qualified: t.qualified,
              "Playoffs %": +(100 * t.probability).toFixed(2),
            }))}
          />
          {impact.length > 0 && (
            <>
              <p>
                Qualification swing in percentage points for the first team when
                winning versus losing. Only projected games with both outcomes
                are shown.
              </p>
              <ResultTable rows={impact} />
            </>
          )}
        </>
      )}
    </FantasyScenario>
  );
}
