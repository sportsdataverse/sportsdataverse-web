"use client";
import { useState } from "react";
import {
  datedReport,
  planReports,
  type Format,
  type Snapshot,
} from "@lib/matchupReport";
import { Button } from "@components/ui/button";
import ResultTable from "./ResultTable";

export default function MatchupPreview({ archive }: { archive: Snapshot[] }) {
  const [game, choose] = useState(archive[0].game);
  const [format, select] = useState<Format>("matchup");
  const [date, setDate] = useState(
    new Date(archive[0].published).toISOString().slice(0, 19),
  );
  const [time, setTime] = useState("09:00");
  const [jobs, queue] = useState<ReturnType<typeof planReports>>([]);
  const cutoff = Date.parse(date + "Z");
  const report = datedReport(archive, game, format, cutoff);
  const field = "rounded border bg-background p-2";
  return (
    <section className="space-y-3 rounded-lg border p-4">
      <h2 className="font-semibold">Game report planner</h2>
      <p className="text-sm">
        Preview approved snapshots at a fixed cutoff. The schedule is a local
        simulation. Postponements hold the report.
      </p>
      <div className="flex flex-wrap gap-3" onChange={() => queue([])}>
        <label>
          Game{" "}
          <select
            className={field}
            value={game}
            onChange={(e) => choose(e.target.value)}
          >
            {[...new Set(archive.map((r) => r.game))].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
        </label>
        <label>
          Template{" "}
          <select
            className={field}
            value={format}
            onChange={(e) => select(e.target.value as Format)}
          >
            <option value="matchup">Both teams</option>
            <option value="home opponent">Home team’s opponent</option>
            <option value="away opponent">Away team’s opponent</option>
          </select>
        </label>
        <label>
          Cutoff UTC{" "}
          <input
            type="datetime-local"
            step="1"
            className={field}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          Daily run UTC{" "}
          <input
            className={field}
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </label>
      </div>
      {report?.rows.length ? (
        <>
          <h3>
            {report.title} · {report.status}
          </h3>
          <p>
            Game time {report.tip} · Published {report.published}
          </p>
          <ResultTable rows={report.rows} />
          <Button
            disabled={!time || report.status === "postponed"}
            onClick={() =>
              queue(planReports(archive, game, format, cutoff, time))
            }
          >
            Preview next three runs
          </Button>
          {jobs.length > 0 && (
            <ResultTable
              rows={jobs.map(({ due, status }) => ({ due, status }))}
            />
          )}
        </>
      ) : (
        <p>No unique approved snapshot at this cutoff.</p>
      )}
    </section>
  );
}
