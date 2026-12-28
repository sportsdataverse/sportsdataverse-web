"use client";

import { useState } from "react";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import type { League } from "@lib/leagueImport";
import {
  projectedPoints,
  pprProfile,
  scoringProfile,
} from "@lib/customScoring";
import ResultTable from "./ResultTable";
import { Button } from "@components/ui/button";

const pretty = (value: unknown) => JSON.stringify(value, null, 2);

export default function CustomScoring({ league }: { league: League }) {
  const [profile, setProfile] = useState(pretty(league.scoring));
  const [data, setData] = useState("");
  const [results, setResults] = useState<ReturnType<typeof projectedPoints>>(
    [],
  );
  const [player, select] = useState(0);
  const [error, show] = useState("");
  function change(next: string) {
    setResults([]);
    show("");
    setProfile(next);
  }
  function score() {
    try {
      setResults(
        projectedPoints(league, JSON.parse(data), JSON.parse(profile)),
      );
      select(0);
      show("");
    } catch {
      setResults([]);
      show(
        "Check the JSON, unique rules and player IDs. Enter each rostered player at most once.",
      );
    }
  }
  function preset(points: 0 | 0.5 | 1) {
    try {
      change(pretty(pprProfile(JSON.parse(profile), points)));
    } catch {
      show(
        "Check the rules before adding a reception weight. Use at most 60 rules.",
      );
    }
  }
  const saved = (() => {
    try {
      return pretty(scoringProfile.parse(JSON.parse(profile)));
    } catch {
      return null;
    }
  })();
  const chosen = results[player];
  const magnitude = Math.max(
    1,
    ...(chosen?.contributions ?? []).map((r) => Math.abs(r.Points ?? 0)),
  );
  const input = "block w-full rounded-md border bg-card p-2 font-mono text-xs";
  return (
    <details className="space-y-3 rounded-md border p-3">
      <summary className="cursor-pointer font-semibold">
        Custom scoring projections
      </summary>
      <p>
        Use the exact player IDs and stat keys from your league. Paste projected
        totals for one period. Changes stay on this page and leave your saved
        league intact.
      </p>
      <details>
        <summary>Example projection for one rostered player</summary>
        <pre className="max-w-full overflow-auto text-xs">
          {pretty([
            {
              player: league.roster[0].player,
              position: league.sport === "nfl" ? "WR" : "G",
              stats: [{ stat: league.scoring[0].stat, value: 6 }],
            },
          ])}
        </pre>
      </details>
      <label className="block">
        Projected lines
        <textarea
          className={input}
          rows={5}
          maxLength={200000}
          value={data}
          onChange={(e) => {
            setResults([]);
            show("");
            setData(e.target.value);
          }}
        />
      </label>
      <p className="text-sm">
        Rules add together. Use negative points for penalties. Add a position to
        limit a rule or a threshold to award its points once when reached.
        Missing values block totals for active rules. Round each contribution to
        four decimals.
      </p>
      <code className="block break-all text-xs">
        {league.sport === "nfl"
          ? '{"stat":"receptions","points":2,"position":"TE","threshold":5}'
          : '{"stat":"rebounds","points":2,"position":"C","threshold":10}'}
      </code>
      <label className="block">
        Scoring rules
        <textarea
          className={input}
          rows={7}
          maxLength={20000}
          value={profile}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <Button
          variant="outline"
          onClick={() => change(pretty(league.scoring))}
        >
          Reset to league
        </Button>
        {league.sport === "nfl" &&
          ([0, 0.5, 1] as const).map((n) => (
            <Button key={n} variant="outline" onClick={() => preset(n)}>
              {n} per reception
            </Button>
          ))}
      </div>
      {league.sport === "nfl" && (
        <p className="text-sm">
          Presets change only the base rule named <code>receptions</code>.
          Rename equivalent stats first.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={score}>Compare projections</Button>
        {saved ? (
          <a
            className="underline"
            download="scoring-profile.json"
            href={
              "data:application/json;charset=utf-8," + encodeURIComponent(saved)
            }
          >
            Save rules as JSON
          </a>
        ) : (
          <span>Check rules to enable saving.</span>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {chosen && (
        <>
          <ResultTable rows={results.map((r) => r.summary)} />
          <label className="block">
            Contribution breakdown
            <select
              className="ml-2 max-w-full rounded border bg-card p-1"
              value={player}
              onChange={(e) => select(+e.target.value)}
            >
              {results.map((r, i) => (
                <option key={i} value={i}>
                  {r.summary.Player}
                </option>
              ))}
            </select>
          </label>
          <figure>
            <figcaption className="text-sm">
              Custom points per rule · Penalties fall left of zero.
            </figcaption>
            {chosen.contributions.map((r, i) => (
              <div
                key={i}
                className="grid grid-cols-[30%_1fr_30%] items-center gap-2 text-xs tabular-nums"
              >
                <span className="break-all">
                  {r.Stat} · {i + 1}
                </span>
                <div className="relative mx-1 h-px bg-border">
                  <span className="absolute left-1/2 h-3 w-px -translate-y-1/2 bg-foreground" />
                  {r.Points !== null && (
                    <svg
                      aria-hidden="true"
                      className="absolute size-3 -translate-x-1/2 -translate-y-1/2"
                      viewBox="-7 -7 14 14"
                      style={{ left: 50 + (50 * r.Points) / magnitude + "%" }}
                    >
                      <path className="fill-chart-cat-1" d={squarePath(12)} />
                    </svg>
                  )}
                </div>
                <span className="break-all text-right">
                  {r.Points ?? "Missing"}
                </span>
              </div>
            ))}
          </figure>
          <ResultTable rows={chosen.contributions} />
        </>
      )}
    </details>
  );
}
