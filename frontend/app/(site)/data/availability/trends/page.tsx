import PublicDataPage, { panel, textLink } from "@components/site/PublicDataPage";
import { auditSelection, type TrendParams } from "@lib/coverageTrendExport";
import type { CoverageTrend } from "@lib/coverageTrends";
import { formatChange } from "@lib/coverageView";
import { license } from "@lib/publicData";

export const metadata = { title: "Usable field trends" };
const link = textLink + " inline-flex min-h-11 items-center";
const signed = new Intl.NumberFormat("en-US", { signDisplay: "exceptZero", maximumFractionDigits: 3 });

function Counts({ cell }: { cell: CoverageTrend["current"] }) {
  const { total, year, usable, missing, audit, source } = cell;
  return <div className="min-w-0">
    <p className="font-semibold">{year} · {usable === null ? "Unknown" : usable + " usable of " + total}</p>
    {missing !== null && <p>{missing} missing · {cell.populated} populated</p>}
    {audit && <>
      <p>{audit.zeroes} recorded zeroes · {audit.excludedZeroes} excluded zeroes</p>
      <p>{audit.nonfinal} nonfinal · {audit.invalid} invalid numbers</p>
    </>}
    {source ? <a className={link} href={source}>Source CSV · {year}</a> : <p>No public release</p>}
  </div>;
}

function Comparison({ row }: { row: CoverageTrend }) {
  const { league, title, field, current, prior, change } = row;
  return <article className={panel + " text-sm tabular-nums [overflow-wrap:anywhere]"}>
    <h2 className="text-lg font-bold">{league} · {title} · {field}</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <Counts cell={current}/>
      {prior && <Counts cell={prior}/>}
    </div>
    {change ? <>
      <p><strong>{change.movement}</strong> · {signed.format(change.rowDelta)} source rows · {signed.format(change.usableDelta)} usable values</p>
      <p>Presence · {formatChange(change.presencePoints)}<br/>Usable share · {formatChange(change.ratePoints)}</p>
      <p>Effect of file size · {signed.format(change.volumeEffect)} values<br/>
        Effect of usable share · {signed.format(change.rateEffect)} values</p>
    </> : <p>Comparison unavailable. {prior ? "One or both measurements are missing." : "No earlier season in the archive."}</p>}
  </article>;
}

export default async function TrendPage({ searchParams }: { searchParams: Promise<TrendParams> }) {
  const view = auditSelection(await searchParams);
  if (!view) return <p className={panel}>This comparison is unavailable. <a className={link} href="/data/availability">Choose coverage filters</a></p>;
  return <PublicDataPage current="availability" title="Usable field trends"
    intro="Compare reported values with those usable for analysis. A postponed game can have a score of zero even though nobody played.">
    <section className={panel + " text-sm"}>
      <h2 className="text-xl font-bold">Compare the selected fields</h2>
      <p>Each selected season is compared with {view.comparison || "the previous calendar year"}. Matrix filters apply to selected
        cells. Baselines stay visible even when they fall outside those filters.</p>
      <nav aria-label="Field changes" className="flex flex-wrap gap-x-4">
        {view.options.map(o => <a href={o.path} key={o.key} aria-current={view.mode === o.key ? "page" : undefined}
          className={link + " aria-[current=page]:font-bold"}>{o.title} · {o.count}</a>)}
      </nav>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">How counts and changes work</summary>
        <p>Zeroes count as populated. We exclude invalid numbers and nonfinal scores from usable counts.
          Text and dates use recorded presence. Excluded zeroes are already included in nonfinal counts.
          A measured zero differs from a missing release.</p>
        <p className="mt-2">Different directions highlights cases where presence and usable share move differently,
          including when one stays flat. Volume only means the row count changed at a constant usable share.
          File size effects hold the baseline share fixed. The remaining change comes from the new share.
          These components can be fractional and are rounded separately.</p>
      </details>
      <div className="flex flex-wrap gap-x-4">
        <a className={link} href={view.back}>Return to filtered coverage</a>
        {view.rows.length > 0 && <a className={link} href={view.download} download>Download field trends (CSV)</a>}
        <a className={link} href={license}>ESPN via SportsDataverse · CC BY 4.0</a>
      </div>
    </section>
    {!view.rows.length && <p>No cells match these filters. Choose another category or adjust the matrix filters.</p>}
    {view.shown.map(row => <Comparison row={row} key={row.slug + row.field + row.current.year}/>)}
    {view.pages > 1 && <nav className="flex flex-wrap items-center gap-x-5" aria-label="Trend pages">
      {view.previous && <a className={link} href={view.previous}>Previous page</a>}
      Page {view.current} of {view.pages}
      {view.next && <a className={link} href={view.next}>Next page</a>}
    </nav>}
  </PublicDataPage>;
}
