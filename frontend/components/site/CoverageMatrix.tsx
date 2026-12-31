"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import { buttonVariants } from "@components/ui/buttonVariants";
import type { FieldCoverage } from "@lib/availability";
import { coverageBounds } from "@lib/coverageBounds";
import { csv } from "@lib/csvRows";
import {
  allCoverage, changes, chooseSeasons, coverageLink, coverageRecords, coverageView, formatChange, previousPair, statusFilters,
  type Cell, type Filters, type VisibleRow,
} from "@lib/coverageView";
import { chartVar } from "@lib/platform/chartTokens";
import { control, textLink } from "./PublicDataPage";

const fills: Record<Cell["status"], string> = {
  Complete: chartVar("seq-5"), Partial: chartVar("seq-3"),
  Missing: chartVar("div-neg-3"), Unknown: "none",
};

function Marker({ status }: { status: Cell["status"] }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="-8 -8 16 16">
    <path d={squarePath(12)} fill={fills[status]}
      stroke={status === "Unknown" ? "currentColor" : "none"} strokeDasharray="3 2" />
  </svg>;
}

function CoverageActions({ url, visible }: { url: string; visible: VisibleRow[] }) {
  const [copy, setCopy] = useState<"ready" | "pending" | "copied" | "manual">("ready");
  const [download, setDownload] = useState<"ready" | "pending" | "failed">("ready");

  async function share() {
    setCopy("pending");
    try { await navigator.clipboard.writeText(url); setCopy("copied"); }
    catch { setCopy("manual"); }
  }

  async function save(event: React.MouseEvent<HTMLButtonElement>) {
    const trigger = event.currentTarget;
    setDownload("pending");
    try {
      const { csv } = await import("@lib/workspaceQuery");
      // Changing filters replaces the action buttons. Discard the old selection in that case.
      if (!trigger.isConnected) return;
      const file = new Blob([csv(coverageRecords(visible))], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "sdv-coverage.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      setDownload("ready");
    } catch { setDownload("failed"); }
  }

  return <>
    <button type="button" className={outline} disabled={copy === "pending"} onClick={share}>
      Copy link
    </button>
    <button type="button" className={outline} disabled={!visible.length || download === "pending"} onClick={save}>
      Download coverage CSV
    </button>
    <span role="status" className="text-sm">
      {copy === "copied" && "Link copied."}
      {copy === "manual" && "Clipboard unavailable. Select and copy this link."}
      {download === "failed" && " Download failed. Try again."}
    </span>
    {copy === "manual" && <input className={control} aria-label="Link to copy" readOnly value={url}
      onFocus={e => e.currentTarget.select()} />}
  </>;
}

function RowBounds({ visible }: { visible: VisibleRow[] }) {
  const [open, setOpen] = useState(false);
  const groups = open ? coverageBounds(visible) : [];
  return <details className="text-sm" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary className="cursor-pointer py-3 font-semibold">How many rows could have gaps?</summary>
    {open && <>
      <p>Only visible fields count. Missing values can overlap on the same rows. At least the largest field gap is affected and at most the sum of gaps, capped at the release size. Unknown counts prevent an estimate.</p>
      <ol className="divide-y">
        {groups.map(g => <li key={g.dataset + g.season} className="break-words py-2 tabular-nums">
          <b>{g.league} · {g.title} · {g.season}</b> · {g.fields}<br />
          {g.rows === null ? "No public release." : g.unknown_fields ? "Unmeasured fields · " + g.unknown_fields :
            <>
              Rows with gaps · {g.min_gaps}–{g.max_gaps} of {g.rows}<br />
              Complete rows · {g.min_complete}–{g.max_complete}
              {g.largest_fields && <p>Largest gap · {g.largest_fields} ({g.min_gaps})</p>}
            </>}
        </li>)}
      </ol>
      <a className={textLink + " inline-flex min-h-11 items-center"} download="coverage-row-bounds.csv"
        href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv(groups))}>Download row bounds (CSV)</a>
    </>}
  </details>;
}

function Measurement({ row, cell }: { row: VisibleRow; cell: Cell }) {
  const { baseline } = row;
  const [open, setOpen] = useState(false);
  const value = (cell.percent ? cell.percent + " " + cell.status : cell.status) +
    (cell.missing ? " · " + cell.missing.toLocaleString("en-US") + " missing" : "");
  const release = "?dataset=" + row.slug + "&season=" + cell.year;
  return <>
    <details onToggle={event => setOpen(event.currentTarget.open)}>
      <summary data-year={cell.year} aria-label={`${row.league} ${row.title} ${row.field}, ${cell.year}. ${value}`}
        className="min-h-11 cursor-pointer rounded-sm py-2 font-medium focus-visible:outline-2 max-sm:before:content-[attr(data-year)] [&>svg]:mx-1 [&>svg]:inline-block [&>svg]:align-middle">
        <Marker status={cell.status} />{value}
      </summary>
      {open && <>
        <p>{cell.detail}</p>
        {cell.total !== null && <div className="flex flex-wrap gap-x-3">
          <Link prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}
            href={"/data/catalog" + release}>Open {cell.year} release</Link>
          <Link prefetch={false} className={textLink + " inline-flex min-h-11 items-center"}
            href={"/data/quality" + release}>Check {cell.year} quality</Link>
        </div>}
      </>}
    </details>
    {baseline && <p className="text-muted-foreground">
      {formatChange(row.delta)} vs {baseline.year} ({baseline.percent ?? baseline.status}).
      {" "}{baseline.detail}
    </p>}
  </>;
}

const label = "grid min-w-0 gap-1.5";
const outline = buttonVariants({ variant: "outline", className: "min-h-11" });
const ghost = buttonVariants({ variant: "ghost", className: "min-h-11" });
const input = control + " min-h-11 min-w-0 cursor-pointer max-sm:text-base";

export default function CoverageMatrix({ rows, initial }: { rows: FieldCoverage[]; initial: Filters }) {
  const [filters, setFilters] = useState(initial);
  const { league, dataset, season, field, status, compare, order, minMissing, change } = filters;
  const leagueRows = rows.filter(r => !league || league === r.league);
  const sources = new Map(leagueRows.map(r => [r.slug, r.league + " · " + r.title]));
  const sourceRows = leagueRows.filter(r => !dataset || dataset === r.slug);
  const fields = [...new Set(sourceRows.map(r => r.field))].sort();
  const seasons = rows[0]?.cells.map(c => String(c.year)) ?? [];
  const { visible, years, counts, total, measured, shown, missing, invalid, comparable } = coverageView(rows, filters);
  const pair = compare ? { season: compare, compare: season } : previousPair(rows, filters);
  const link = invalid ? "" : coverageLink(filters);
  const gaps = counts.Partial + counts.Missing;

  // Keep reloads on the selected cells. Only the public filters go into copied links.
  useEffect(() => {
    if (!link) return;
    const url = new URL(window.location.href);
    const selected = new URL(link).searchParams;
    for (const key of Object.keys(allCoverage)) {
      const value = selected.get(key);
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  }, [link]);

  return <>
    <div data-coverage className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
      <label className={label}>League
        <select className={input} value={league} onChange={e =>
          setFilters({ ...filters, league: e.target.value, dataset: "", field: "" })}>
          <option value="">All leagues</option>
          {[...new Set(rows.map(r => r.league))].map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
      <label className={label}>Coverage status
        <select className={input} value={status} onChange={e => setFilters({ ...filters, status: e.target.value })}>
          <option value="">All statuses</option>
          {statusFilters.map(s => <option key={s}>{s}</option>)}
        </select>
      </label>
      <label className={label + " col-span-2"}>Dataset
        <select className={input} value={dataset} onChange={e => setFilters({ ...filters, dataset: e.target.value, field: "" })}>
          <option value="">All datasets</option>
          {[...sources].map(([id, name]) => <option value={id} key={id}>{name}</option>)}
        </select>
      </label>
      <label className={label + " col-span-2"}>Field
        <select className={input} value={field} onChange={e => setFilters({ ...filters, field: e.target.value })}>
          <option value="">All fields</option>
          {fields.map(f => <option key={f}>{f}</option>)}
        </select>
      </label>
      <label className={label}>Season
        <select className={input} value={season} onChange={e => setFilters(chooseSeasons(filters, e.target.value))}>
          <option value="">All seasons</option>
          {seasons.map(y => <option key={y}>{y}</option>)}
        </select>
      </label>
      <label className={label}>Compare with
        <select className={input + " disabled:cursor-default disabled:opacity-60"} disabled={!season}
          value={compare} onChange={e => setFilters(chooseSeasons(filters, season, e.target.value))}>
          <option value="">None</option>
          {seasons.filter(y => y !== season).map(y => <option key={y}>{y}</option>)}
        </select>
      </label>
    </div>
    <div className="grid grid-cols-2 items-end gap-3 text-sm md:grid-cols-4">
      <h2 className="col-span-2 font-headline text-xl font-bold uppercase">Field coverage</h2>
      <label className={label}>Order fields
        <select className={input} value={order} onChange={e => setFilters({ ...filters, order: e.target.value })}>
          <option value="">Catalog order</option>
          <option value="lowest">Lowest first</option>
          <option value="missing">Most missing</option>
          {compare && <option value="drop">Largest drop</option>}
        </select>
      </label>
      <label className={label}>Minimum missing
        <input className={control + " min-h-11 min-w-0 max-sm:text-base"} inputMode="numeric" value={minMissing}
          placeholder="Any" aria-invalid={invalid} aria-describedby="minimum-help"
          onChange={e => setFilters({ ...filters, minMissing: e.target.value })} />
      </label>
    </div>
    <p id="minimum-help" className="text-sm text-muted-foreground">
      {invalid ? <span role="alert">Use 0 or a positive whole number without separators or leading zeros. Maximum 9,007,199,254,740,991.</span> :
        "Minimum per field and season. Leave blank to include unknowns."}
      {order === "drop" ? " Largest percentage-point drops first, unavailable pairs last." :
        order && <> Sorted by {order === "missing" ? "total missing values" : "lowest coverage"} across visible seasons, unmeasured fields last.</>}
    </p>
    <div className="flex flex-wrap items-end gap-2 text-sm">
      {pair && <button type="button" className={outline} onClick={() => setFilters({ ...filters, ...pair })}>
        {compare ? "Swap seasons" : `Compare ${pair.season} vs ${pair.compare}`}
      </button>}
      {compare && <label className={label}>Coverage change
        <select className={input} value={change} onChange={e => setFilters({ ...filters, change: e.target.value })}>
          <option value="">All pairs</option>
          {Object.entries(changes).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        </select>
      </label>}
      <button type="button" className={ghost} onClick={() => setFilters(allCoverage)}>Clear filters</button>
      {minMissing && <button type="button" className={outline}
        onClick={() => setFilters({ ...filters, minMissing: "" })}>Clear minimum</button>}
      {link && visible.length > 0 && <a className={textLink + " inline-flex min-h-11 items-center"}
        href={"/data/availability/trends" + new URL(link).search}>Review usable field trends</a>}
      {link && <CoverageActions key={link} url={link} visible={visible} />}
    </div>
    <p role="status" className="text-sm tabular-nums">
      {compare
        ? <>{season} vs {compare} · {comparable} comparable, {total - comparable} unavailable before filtering.</>
        : <>{measured} of {total} field and season combinations measured.</>}
      {" "}Showing {shown} of {total}.
      {missing !== null && <> {missing.toLocaleString("en-US")} missing field {missing === 1 ? "value" : "values"} shown.
        {missing > 1 && " One row may have several."}</>}
    </p>
    <div role="group" aria-label="Filter by coverage status" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      {statusFilters.map(s => <button key={s} type="button"
        aria-pressed={status === s} onClick={() => setFilters({ ...filters, status: s === status ? "" : s })}
        className="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-md border px-2 text-sm tabular-nums last:col-span-2 hover:bg-muted focus-visible:outline-2 aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-semibold">
        {s !== "Gaps" && <Marker status={s} />}{s} {s === "Gaps" ? gaps : counts[s]}
      </button>)}
    </div>
    <p className="text-sm text-muted-foreground">Gaps include partial and missing cells. Unknown cells have no verified count.</p>
    {visible.length > 0 && <RowBounds visible={visible} />}
    {!visible.length ? <p>No matching cells. {change ? "Try all pairs or clear filters." :
      minMissing ? "Adjust or clear the minimum." : "Choose another status or clear filters."}</p> :
      <div className="min-w-0 overflow-x-auto rounded-lg border">
        <table key={link} className="w-full text-left text-sm tabular-nums max-sm:block">
          <caption className="sr-only">Public field coverage by season</caption>
          <thead className="bg-muted max-sm:sr-only">
            <tr><th scope="col" className="p-3">Dataset and field</th>
              {years.map(y => <th scope="col" className="p-3" key={y}>{y}</th>)}
            </tr>
          </thead>
          <tbody className="max-sm:block">
            {visible.map(row => <tr className="border-t align-top first:border-0 max-sm:block" key={row.slug + "/" + row.field}>
              <th scope="row" className="max-w-52 bg-card p-3 font-normal max-sm:block max-sm:max-w-none">
                <span className="block text-muted-foreground">{row.league} · {row.title}</span>
                <code className="break-all">{row.field}</code>
                {order === "missing" && row.cells.length > 1 && row.fieldMissing !== null &&
                  <span className="block">{row.fieldMissing.toLocaleString("en-US")} missing in total</span>}
              </th>
              {years.map(y => {
                const cell = row.cells.find(c => c.year === y);
                return cell ? <td key={y} className="px-3 py-1 max-sm:block">
                  <Measurement row={row} cell={cell} />
                </td> : <td className="p-3 text-muted-foreground max-sm:hidden" key={y}>
                  <span aria-hidden="true">—</span><span className="sr-only">Filtered out</span>
                </td>;
              })}
            </tr>)}
          </tbody>
        </table>
      </div>}
  </>;
}
