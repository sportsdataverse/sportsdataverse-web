"use client";
import { useState } from "react";
import { bestBall } from "@lib/bestBall";
import type { League } from "@lib/leagueImport";
import FantasyScenario from "./FantasyScenario";
import ResultTable from "./ResultTable";
import HistoryPlot from "./HistoryPlot";

function Results({ result }: { result: ReturnType<typeof bestBall> }) {
  const [week, select] = useState(1);
  const rows = result.sample.filter((r) => r.Week === week);
  return (
    <>
      <h4>Season outcomes · seed {result.seed}</h4>
      <p>
        {result.runs} head-to-head seasons of {result.weeks} weeks. Higher
        season points win, with half credit for ties. P10, P50 and P90 are
        nearest-rank season point percentiles. Each score is rounded to two
        decimal places before lineups are selected.
      </p>
      <ResultTable rows={result.summary} />
      <h4>First simulation</h4>
      <label className="block">
        Best ball week
        <select
          className="ml-2 rounded border bg-card p-2"
          value={week}
          onChange={(e) => select(Number(e.target.value))}
        >
          {Array.from({ length: result.weeks }, (_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      <p>
        Each week fills as many slots as possible, then maximizes points.
        Vacancies score zero. Eligible counts include players who can fill
        multiple slots, but each can start only once.
      </p>
      <HistoryPlot
        plot={{
          label: "Available depth by lineup row",
          x: "Row",
          y: "Eligible players",
          points: rows.map((r, i) => ({
            name: r.Team + " · " + r.Slot,
            x: i + 1,
            y: r.Eligible,
          })),
        }}
      />
      <ResultTable
        rows={rows.map((r, i) => ({
          Row: i + 1,
          ...r,
          Player: r.Player ?? "Vacant",
        }))}
      />
    </>
  );
}

export default function BestBall({ league }: { league: League }) {
  const sizes = new Map<string, number>();
  for (const { team } of league.roster)
    sizes.set(team, (sizes.get(team) ?? 0) + 1);
  const teams = [...sizes.keys()]
    .filter((team) => sizes.get(team)! <= 32)
    .slice(0, 2);
  if (teams.length < 2)
    return (
      <p>Best ball requires two populated teams with up to 32 players each.</p>
    );
  const pos = league.sport === "nfl" ? "WR" : "G";
  const example = {
    seed: 42,
    teams,
    slots: [{ slot: pos, accepts: [pos] }],
    players: league.roster
      .filter((p) => teams.includes(p.team))
      .map((p, i) => ({
        player: p.player,
        positions: [pos],
        deviation: 3,
        weeks: [10 + i, 12 + i],
      })),
  };
  return (
    <FantasyScenario
      title="Best ball roster simulations"
      name="Best ball"
      example={example}
      instructions="Compare two imported rosters. Include every player on both teams. Enter expected weekly points under your league scoring, using null for byes or unavailable weeks. Scores vary independently with each player’s normal standard deviation. Use zero deviation for fixed scores."
      help="Use two distinct team IDs, up to 32 players each, 1–12 unique slots, 1–22 matching weeks, nonnegative deviations and a whole seed from 0 to 4294967295."
      action="Simulate best ball"
      calculate={(q) => bestBall(league, q)}
    >
      {(result) => <Results result={result} />}
    </FantasyScenario>
  );
}
