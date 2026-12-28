"use client";
import type { League } from "@lib/leagueImport";
import { playoffStarts, tradeReplay } from "@lib/studies/fantasy";
import { RunStudy } from "./RunStudy";
export default function LeagueStudies({
  league,
  developer,
}: {
  league: League;
  developer: boolean;
}) {
  const studies = [];
  if (league.sport === "nba") studies.push(playoffStarts(league));
  if (developer && new Set(league.roster.map((p) => p.team)).size >= 2)
    studies.push(tradeReplay(league));
  return studies.map((study) => (
    <details key={study.title} className="space-y-3 rounded-lg border p-3">
      <summary className="py-3 cursor-pointer font-semibold">
        {study.title}
      </summary>
      <RunStudy study={study} />
    </details>
  ));
}
