"use client";
import { useState } from "react";
import { dynasty } from "@lib/dynasty";
import type { League } from "@lib/leagueImport";
import FantasyScenario from "./FantasyScenario";
import ResultTable from "./ResultTable";
import HistoryPlot from "./HistoryPlot";

function Results({ data }: { data: ReturnType<typeof dynasty> }) {
  const [i, select] = useState(0);
  const focus = data[i];
  return (
    <>
      <h4>Dynasty values</h4>
      <ResultTable rows={data.map((r) => r.summary)} />
      <label className="block">
        Annual breakdown
        <select
          className="block w-full rounded border bg-card p-2"
          value={i}
          onChange={(e) => select(+e.target.value)}
        >
          {data.map((p, n) => (
            <option key={p.summary.Player} value={n}>
              {p.summary.Player} · {p.summary.Position}
            </option>
          ))}
        </select>
      </label>
      {focus.summary.Value === null && (
        <p role="status">
          Incomplete coverage. Check missing years, league stats and age groups.
          No overall value was calculated.
        </p>
      )}
      <HistoryPlot
        plot={{
          label: "Discounted annual contribution",
          x: "Year",
          y: "Points",
          connect: true,
          points: focus.annual.map((y) => ({
            name: "Age " + y.Age,
            x: y.Year,
            y: y.Value,
          })),
        }}
      />
      <ResultTable rows={focus.annual} />
      <p>
        Low and high values use the supplied cohort scenarios after discounting.
        They are scenario bounds and do not estimate a confidence level.
      </p>
    </>
  );
}

export default function Dynasty({ league }: { league: League }) {
  const position = league.sport === "nfl" ? "QB" : "G";
  const example = {
    years: 2,
    discountPct: 10,
    cohorts: [
      { age: 24, position, low: 0.8, expected: 1, high: 1.2 },
      { age: 25, position, low: 0.8, expected: 1.05, high: 1.25 },
    ],
    players: league.roster
      .slice(0, 2)
      .map((p) => ({
        player: p.player,
        position,
        age: 24,
        games: [12, 14],
        perGame: league.scoring.map((r) => ({ stat: r.stat, value: 1 })),
      })),
  };
  return (
    <FantasyScenario
      title="Dynasty player valuation"
      name="Dynasty"
      action="Calculate dynasty values"
      example={example}
      instructions="Set a horizon of 1–10 years and an annual discount percentage. Enter projected games by year, per-game stats for your league rules and age-by-position multipliers relative to baseline production. Year one is undiscounted. Use up to 100 rostered players."
      help="Check roster IDs, age, discount, horizon, stats and unique age groups. Multipliers must increase or stay equal from low to high."
      calculate={(q) => dynasty(league, q)}
    >
      {(data) => <Results data={data} />}
    </FantasyScenario>
  );
}
