"use client";
import { useState } from "react";
import { Button } from "@components/ui/button";
import type { League } from "@lib/leagueImport";
import { scheduleLuck } from "@lib/scheduleLuck";
import HistoryPlot from "./HistoryPlot";
import ResultTable from "./ResultTable";

const round = (n: number) => +n.toFixed(4);

export default function ScheduleLuck({ league }: { league: League }) {
  const [input, set] = useState("");
  const [teams, show] = useState<ReturnType<typeof scheduleLuck>>([]);
  const [selected, pick] = useState(0);
  const [error, warn] = useState(false);
  const team = teams[selected];
  const a = league.teams[0].id,
    b = league.teams[1].id;
  return (
    <details className="space-y-3 rounded-md border p-3">
      <summary className="cursor-pointer font-semibold">
        Schedule luck and expected wins
      </summary>
      <p>
        Paste one season of head-to-head matchups using the team IDs above. Each
        team can appear once per week. Include every final score, including
        losses. Byes, open games and omitted teams are excluded.
      </p>
      <details>
        <summary>Example matchup format</summary>
        <pre className="max-w-full overflow-auto text-xs">
          {JSON.stringify(
            [
              { week: 1, state: "final", a, b, scoreA: 12, scoreB: 10 },
              { week: 2, state: "open", a, b },
              { week: 3, state: "bye", a },
            ],
            null,
            2,
          )}
        </pre>
      </details>
      <label className="block">
        Matchup JSON
        <textarea
          className="block w-full rounded border bg-card p-2 font-mono text-xs"
          rows={5}
          maxLength={200000}
          value={input}
          onChange={(e) => {
            show([]);
            set(e.target.value);
            warn(false);
          }}
        />
      </label>
      <Button
        onClick={() => {
          try {
            const result = scheduleLuck(league, JSON.parse(input));
            show(result);
            pick(
              Math.max(
                0,
                result.findIndex((t) => t.included.length),
              ),
            );
            warn(false);
          } catch {
            show([]);
            warn(true);
          }
        }}
      >
        Calculate expected wins
      </Button>
      {error && (
        <p role="alert">
          Check team IDs, weeks 1–52 and final scores. Use each team at most
          once per week.
        </p>
      )}
      {team && (
        <>
          <p>
            Expected wins add each week’s share of opponents beaten among teams
            with final scores. Ties earn half a win in both columns. Positive
            luck means more actual wins than expected. Season totals use
            unrounded weekly values.
          </p>
          <ResultTable
            rows={teams.map((t) => ({
              Team: t.name,
              ID: t.id,
              Games: t.included.length,
              Actual: t.actual,
              Expected: round(t.expected),
              Luck: round(t.luck),
            }))}
          />
          <label className="block">
            Weekly results
            <select
              className="block w-full rounded-md border bg-card p-2"
              value={selected}
              onChange={(e) => pick(+e.target.value)}
            >
              {teams.map((t, i) => (
                <option key={t.id} value={i}>
                  {t.name} · {t.id}
                </option>
              ))}
            </select>
          </label>
          {team.included.length ? (
            <div key={team.id} className="space-y-3">
              <HistoryPlot
                plot={{
                  label: "Weekly win expectation",
                  x: "Week",
                  y: "Expected wins (%)",
                  probability: true,
                  points: team.included.map((r) => ({
                    x: r.Week,
                    y: round(100 * r.Expected),
                    name: team.name,
                  })),
                }}
              />
              <ResultTable
                rows={team.included.map((r) => ({
                  ...r,
                  Expected: round(r.Expected),
                  Luck: round(r.Luck),
                }))}
              />
            </div>
          ) : (
            <p>No completed matchups for this team.</p>
          )}
        </>
      )}
    </details>
  );
}
