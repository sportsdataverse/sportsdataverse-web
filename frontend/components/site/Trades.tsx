"use client";
import { tradePreview } from "@lib/fantasyTrades";
import type { League } from "@lib/leagueImport";
import FantasyScenario from "./FantasyScenario";
import ResultTable from "./ResultTable";

export default function Trades({ league }: { league: League }) {
  const teams = league.teams
    .filter((t) => league.roster.some((p) => p.team === t.id))
    .slice(0, 2);
  if (teams.length < 2) return null;
  const trade = teams.map((t) => ({
    team: t.id,
    send: [league.roster.find((p) => p.team === t.id)!.player],
  }));
  const players = league.roster
    .filter((p) => teams.some((t) => t.id === p.team))
    .map((p, i) => ({
      player: p.player,
      positions: ["FLEX"],
      points: (i % 10) + 10,
      bye: false,
    }));
  return (
    <FantasyScenario
      title="Trade evaluation"
      name="Trade"
      action="Preview trade"
      example={{
        trade,
        slots: [{ slot: "Starter", accepts: ["FLEX"] }],
        players,
      }}
      instructions="List players each manager sends and every starter slot. Supply weekly points under your league scoring for every player on those two rosters. A vacant required slot blocks the projected total. Roster size and salary limits are outside this preview."
      help="Use two teams with distinct player IDs. Check ownership, slots, weekly points and outgoing lists."
      calculate={(q) => tradePreview(league, q)}
    >
      {(result) => (
        <>
          <h4>Projected starters</h4>
          <ResultTable
            rows={result.map((r) => ({
              Team: r.team,
              Before: r.before,
              After: r.after,
              Change: r.change,
              "Bench depth": r.bench.length,
            }))}
          />
          {result.map((s) => (
            <section className="space-y-2" key={s.team}>
              <h4>{s.team} · Lineup</h4>
              <ResultTable rows={s.starters} />
              <p className="break-words">
                Bench after trade · {s.bench.join(", ") || "Empty"}
              </p>
            </section>
          ))}
        </>
      )}
    </FantasyScenario>
  );
}
