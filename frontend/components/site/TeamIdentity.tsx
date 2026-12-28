"use client";

import { useState } from "react";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import {
  compareIdentity,
  examples,
  identitySchema,
  type Season,
} from "@lib/teamIdentity";
import ResultTable from "./ResultTable";

function Comparison({ season }: { season: Season }) {
  const { teams } = season;
  const [first, setFirst] = useState(0);
  const [second, setSecond] = useState(1);
  const [league, setLeague] = useState(teams[0].league);
  const rows = compareIdentity(season, [first, second], league);
  const select = "block w-full rounded-md border bg-card p-2";
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">
        {season.season} · {teams[0].sport}
      </h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {[first, second].map((id, i) => (
          <label key={i} className="min-w-0">
            Team {i + 1}
            <select
              className={select}
              value={id}
              onChange={(e) =>
                (i === 0 ? setFirst : setSecond)(+e.target.value)
              }
            >
              {teams.map((t, n) => (
                <option
                  key={n}
                  disabled={n === (i === 0 ? second : first)}
                  value={n}
                >
                  {t.team} · {t.league}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label className="min-w-0">
          Reference league
          <select
            className={select}
            value={league}
            onChange={(e) => setLeague(e.target.value)}
          >
            {[...new Set(teams.map((t) => t.league))].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      </div>
      <figure className="space-y-3 rounded-lg border bg-card p-4">
        <figcaption className="break-words font-semibold">
          Percentiles against {league}
        </figcaption>
        {rows.slice(0, 3).map((r, i) => (
          <div key={r.Measure}>
            <h3 className="text-sm font-medium">{r.Measure}</h3>
            {[r, rows[i + 3]].map((item, j) => (
              <div
                key={j}
                className="grid grid-cols-[28%_1fr_3rem] items-center gap-2 text-sm tabular-nums"
              >
                <span className="break-words">
                  {item.Team} · {item.League}
                </span>
                <div className="relative mx-2 h-px bg-border">
                  {item.Percentile !== null && (
                    <svg
                      aria-hidden="true"
                      style={{ left: item.Percentile + "%" }}
                      viewBox="-7 -7 14 14"
                      className="absolute size-3 -translate-x-1/2 -translate-y-1/2"
                    >
                      <path
                        d={squarePath(12)}
                        className={
                          j === 0 ? "fill-chart-cat-1" : "fill-chart-cat-2"
                        }
                      />
                    </svg>
                  )}
                </div>
                <span className="text-right">{item.Percentile ?? "—"}</span>
              </div>
            ))}
          </div>
        ))}
        <p className="text-sm text-muted-foreground">
          Each scale runs from 0 to 100. Count teams below the value plus half
          of ties, including the selected team if in the league. Missing
          measures are excluded.
        </p>
      </figure>
      <ResultTable rows={rows} />
    </section>
  );
}

export default function TeamIdentity() {
  const [season, load] = useState(examples.Football);
  const [input, set] = useState(JSON.stringify(examples.Football, null, 2));
  const [error, warn] = useState(false);
  const [version, reset] = useState(0);
  function replace(next: Season) {
    load(next);
    reset((n) => n + 1);
    warn(false);
  }
  return (
    <>
      <details className="space-y-3 rounded-lg border p-4">
        <summary className="cursor-pointer font-medium">
          Season totals · Load an example or paste JSON
        </summary>
        <p className="text-sm">
          Use one sport and season with 2–300 teams. Count only classified snaps
          and their yards in football. Basketball threes count attempts. Data
          stays on this page.
        </p>
        <div className="flex gap-4">
          {(["Football", "Basketball"] as const).map((name) => (
            <button
              className="text-primary underline"
              key={name}
              onClick={() => {
                replace(examples[name]);
                set(JSON.stringify(examples[name], null, 2));
              }}
            >
              {name} example
            </button>
          ))}
        </div>
        <textarea
          className="block w-full rounded-md border bg-card p-2 font-mono text-xs"
          rows={7}
          maxLength={100000}
          aria-label="Season totals"
          value={input}
          onChange={(e) => set(e.target.value)}
        />
        <button
          className="rounded-md bg-primary px-3 py-2 text-primary-foreground"
          onClick={() => {
            try {
              replace(identitySchema.parse(JSON.parse(input)));
            } catch {
              warn(true);
            }
          }}
        >
          Apply season
        </button>
        {error && (
          <p role="alert">
            Check team names, league, sport and totals. The previous comparison
            is unchanged.
          </p>
        )}
      </details>
      <p className="text-sm">
        {Object.values(examples).some(
          (example) => JSON.stringify(example) === JSON.stringify(season),
        )
          ? "Fictional example"
          : "Applied season totals"}{" "}
        · Two teams, one reference league
      </p>
      <Comparison key={version} season={season} />
    </>
  );
}
