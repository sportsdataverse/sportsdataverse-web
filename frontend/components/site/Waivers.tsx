"use client";
import { waivers } from "@lib/waivers";
import type { League } from "@lib/leagueImport";
import FantasyScenario from "./FantasyScenario";
import ResultTable from "./ResultTable";

export default function Waivers({ league }: { league: League }) {
  const team = league.roster[0].team;
  const players = league.roster
    .filter((p) => p.team === team)
    .map((p) => ({
      player: p.player,
      positions: ["FLEX"],
      points: 12,
      bye: false,
    }));
  return (
    <FantasyScenario
      title="Waiver wire recommendations"
      name="Waiver"
      action="Rank free agents"
      example={{
        asOf: "2025-10-01T12:00:00Z",
        team,
        slot: "Starter",
        slots: [{ slot: "Starter", accepts: ["FLEX"] }],
        players,
        available: [
          { player: "FreeAgent", positions: ["FLEX"], points: 17, bye: false },
        ],
      }}
      instructions="Choose one required slot and enter the roster timestamp in UTC. Supply weekly points under league scoring for everyone on this team and potential free agents. All other starters are optimized. The proposed drop is the unused player with the lowest supplied points. No claims are submitted."
      help="Check team and slot IDs, positions, unique projections and timestamp. You must be able to fill every other slot and drop one player."
      calculate={(q) => waivers(league, q)}
    >
      {(r) => (
        <>
          <h4>Waiver ranking</h4>
          <p className="break-words">
            {r.team} · snapshot {r.asOf} · {r.slot} accepts{" "}
            {r.accepts.join(", ")}
          </p>
          <p>
            {r.baseline === null
              ? "A required slot is empty. Rank legal lineups by total points. Gain is unavailable."
              : "Best current lineup · " +
                r.baseline +
                " points. Showing positive gains only."}
          </p>
          {!!r.byes.length && (
            <p className="break-words">
              On bye and excluded · {r.byes.join(", ")}
            </p>
          )}
          {r.ranked.length ? (
            <ResultTable rows={r.ranked} />
          ) : (
            <p>No eligible additions improve this lineup.</p>
          )}
        </>
      )}
    </FantasyScenario>
  );
}
