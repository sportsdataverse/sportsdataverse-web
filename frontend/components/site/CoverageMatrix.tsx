"use client";

import Link from "next/link";
import { useState } from "react";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import type { FieldCoverage } from "@lib/availability";
import { chartVar } from "@lib/platform/chartTokens";
import { archive, license } from "@lib/publicData";
import { control, textLink } from "./PublicDataPage";

type Cell = FieldCoverage["cells"][number];
const fills: Record<Cell["status"], string> = {
  Complete: chartVar("seq-5"), Partial: chartVar("seq-3"),
  Missing: chartVar("div-neg-3"), Unknown: "none",
};

function Marker({ cell }: { cell: Cell }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="-8 -8 16 16">
    <path d={squarePath(12)} fill={fills[cell.status]}
      stroke={cell.status === "Unknown" ? "currentColor" : "none"} strokeDasharray="3 2" />
  </svg>;
}

export default function CoverageMatrix({ rows, initial }: { rows: FieldCoverage[]; initial: string }) {
  const [league, setLeague] = useState("");
  const [dataset, setDataset] = useState(initial);
  const [field, setField] = useState("");
  const [season, setSeason] = useState("");
  const leagueRows = rows.filter(r => !league || league === r.league);
  const sources = new Map(leagueRows.map(r => [r.slug, r.league + " · " + r.title]));
  const sourceRows = leagueRows.filter(r => !dataset || dataset === r.slug);
  const fields = [...new Set(sourceRows.map(r => r.field))].sort();
  const visible = sourceRows.filter(r => !field || r.field === field);
  const years = rows[0]?.cells.map(c => c.year) ?? [];
  const show = (year: number) => !season || String(year) === season;
  const cells = visible.flatMap(r => r.cells.filter(c => show(c.year)));
  return <>
    <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-[1fr_2fr_1fr_2fr]">
      <label className="grid gap-1.5">League
        <select className={control} value={league} onChange={e => {
          setLeague(e.target.value); setDataset(""); setField("");
        }}>
          <option value="">All leagues</option>
          {[...new Set(rows.map(r => r.league))].map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5">Dataset
        <select className={control} value={dataset} onChange={e => {
          setDataset(e.target.value); setField("");
        }}>
          <option value="">All datasets</option>
          {[...sources].map(([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5">Season
        <select className={control} value={season} onChange={e => setSeason(e.target.value)}>
          <option value="">All seasons</option>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5">Field
        <select className={control} value={field} onChange={e => setField(e.target.value)}>
          <option value="">All fields</option>
          {fields.map(f => <option key={f}>{f}</option>)}
        </select>
      </label>
    </div>
    <p role="status" className="text-sm text-muted-foreground">
      {cells.filter(c => c.status !== "Unknown").length} of {cells.length} field and season combinations measured.
      {" "}Unknown means there is no verified count. Missing means no row has a usable value.
    </p>
    <div className="overflow-x-auto rounded-lg border [scroll-padding-left:11rem]">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">Public field coverage by season</caption>
        <thead className="bg-muted">
          <tr><th scope="col" className="p-3">Dataset and field</th>
            {years.filter(show).map(year => <th scope="col" className="p-3" key={year}>{year}</th>)}
          </tr>
        </thead>
        <tbody>
          {visible.map(r => <tr className="border-t" key={r.slug + r.field}>
            <th scope="row" className="sticky left-0 z-10 min-w-32 max-w-44 bg-card p-3 font-normal">
              <span className="block text-xs text-muted-foreground">{r.league} · {r.title}</span>
              <code className="break-all">{r.field}</code>
            </th>
            {r.cells.filter(c => show(c.year)).map(c => <td key={c.year} className="min-w-36 p-3">
              <details>
                <summary className="cursor-pointer list-none focus-visible:outline-2">
                  <span className="sr-only">{r.league} {r.title} {r.field}, {c.year}. </span>
                  <span className="flex items-center gap-2">
                    <Marker cell={c} /><strong>{c.percent ?? c.status}</strong>
                  </span>
                  {c.percent && <span className="pl-6 text-xs text-muted-foreground">{c.status}</span>}
                </summary>
                <p className="mt-2 text-xs">{c.detail}</p>
              </details>
            </td>)}
          </tr>)}
        </tbody>
      </table>
    </div>
    <p className="text-sm text-muted-foreground">
      Counts use every row of each verified CSV. Blank values, missing-value codes and team placeholders
      in player names are excluded. A recorded zero counts as populated. Coverage measures presence only.
      {" "}ESPN via <a className={textLink} href={archive}>SportsDataverse</a>
      {" "}· <a className={textLink} href={license}>CC BY 4.0</a>
      {" "}· <Link className={textLink} href="/data/releases">Download source files</Link>
    </p>
  </>;
}
