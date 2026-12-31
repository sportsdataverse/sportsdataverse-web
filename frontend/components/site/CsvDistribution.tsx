"use client";

import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import {
  binCounts, distribution, percentile, practice, scoreBand, referenceRank, summaryCsv,
  type Distribution, type Settings,
} from "@lib/csvDistribution";
import { markers } from "@lib/csvProfile";
import { csv } from "@lib/workspaceQuery";
import CsvSource from "./CsvSource";
import { csvButton, csvSelect, KeySelect, saveReport, type CsvSheet } from "./CsvPair";
import { panel } from "./PublicDataPage";
import SquareSeries from "./SquareSeries";

const histogram = defineTable<{ bin: number; range: string; count: number; share: string; cumulative_count: number }>()
  .columns(c => [
    c.int("bin", { label: "Bin" }), c.text("range", { label: "Range" }),
    c.int("count", { label: "Rows" }), c.text("share", { label: "Share" }),
    c.int("cumulative_count", { label: "Running count" }),
  ]).build();

const records = defineTable<{ source_row: number; bin: string; status: string }>()
  .columns(c => [
    c.int("source_row", { label: "Source row" }), c.text("bin", { label: "Bin" }), c.text("status", { label: "Result" }),
  ]).build();

function Trace({ data }: { data: Distribution }) {
  const [view, select] = useState("Outliers");
  const [start, jump] = useState(0);
  const audit = data.audit.filter(r => {
    if (view === "All") return true;
    if (view === "Excluded") return r.bin === null;
    if (view === "Outliers") return r.status === "Low" || r.status === "High";
    return String(r.bin) === view;
  });
  const page = audit.slice(start, start + 15).map(r => ({ ...r, bin: String(r.bin ?? "—") }));
  return <section className={panel}>
    <h2 className="text-xl font-bold">Trace source rows</h2>
    <label className="grid min-w-0 gap-1">Review rows
      <select className={csvSelect} value={view} onChange={e => { select(e.target.value); jump(0); }}>
        <option>Outliers</option><option>Excluded</option><option>All</option>
        {data.histogram.map(b => <option key={b.bin} value={b.bin}>Bin {b.bin}</option>)}
      </select>
    </label>
    <p>Row 1 is the first record after the header. This view and download omit cell values.</p>
    <p role="status">{audit.length ? "Rows " + (start + 1) + "–" + (start + page.length) + " of " + audit.length : "No rows in this view."}</p>
    {!!page.length && <DataTable label="Row classifications" spec={records} rows={page}/>}
    <div className="flex flex-wrap gap-2">
      {audit.length > 15 && <>
        <button className={csvButton} disabled={!start} onClick={() => jump(start - 15)}>Previous rows</button>
        <button className={csvButton} disabled={start + page.length >= audit.length} onClick={() => jump(start + 15)}>Next rows</button>
      </>}
      <button className={csvButton} disabled={!audit.length} onClick={() => saveReport(csv(audit), "distribution-rows.csv")}>Save matching rows CSV</button>
    </div>
  </section>;
}

function Scores({ data }: { data: Distribution }) {
  const [p, set] = useState("90");
  const [raw, enter] = useState("");
  const estimate = /^([1-9]?\d|100)$/.test(p) ? percentile(data.sorted, Number(p)) : null;
  const rank = referenceRank(data.sorted, raw);
  const s = data.summary;
  return <section className={panel + " [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Score landmarks</h2>
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {([["Minimum", s.min], ["P25", s.q1], ["Median", s.median], ["P75", s.q3], ["Maximum", s.max]] as const)
        .map(([label, v]) => <div key={label}><dt>{label}</dt><dd className="font-semibold">{v}</dd></div>)}
    </dl>
    <p>Interquartile range {s.iqr} · {s.below} below {s.low_fence} · {s.above} above {s.high_fence}</p>
    <p className="text-sm">Outlier fences extend {s.factor} times the interquartile range beyond P25 and P75.
      Values exactly on a fence stay inside. Outliers are review cues and count in every calculation.</p>
    {!s.iqr && <p>The middle half has no spread. Any value outside that single score is flagged.</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="min-w-0 space-y-2">
        <label className="grid gap-1">Percentile (0–100)
          <input className={csvSelect} inputMode="numeric" maxLength={3} value={p} onChange={e => set(e.target.value)}/>
        </label>
        <p role="status">{estimate === null ? "Enter a whole percentile from 0 to 100." : "P" + p + " · " + estimate}</p>
        <p className="text-sm">Percentiles interpolate linearly between sorted scores at position (n − 1) × p / 100, starting at zero.</p>
      </div>
      <div className="min-w-0 space-y-2">
        <label className="grid gap-1">Reference score
          <input className={csvSelect} autoComplete="off" maxLength={120} value={raw} onChange={e => enter(e.target.value)}/>
        </label>
        <p role="status">{rank ? rank.below + " below · " + rank.equal + " equal · " + rank.above + " above" : raw ? "Enter a plain number." : "Compare a score to the selected sample."}</p>
        {rank && <p>{rank.atOrBelow.toFixed(2)}% at or below the reference score</p>}
      </div>
    </div>
    <button disabled={estimate === null} className={csvButton} onClick={() => saveReport(summaryCsv(data, Number(p)), "distribution-summary.csv")}>Save summary CSV</button>
  </section>;
}

function Band({ data }: { data: Distribution }) {
  const { min, max, q1, q3 } = data.summary;
  const [low, setLow] = useState(String(q1));
  const [high, setHigh] = useState(String(q3));
  const [open, toggle] = useState(false);
  const band = scoreBand(data, low, high, open);
  function preset(a: number, b: number) {
    setLow(String(a));
    setHigh(String(b));
    toggle(false);
  }
  return <section className={panel + " [overflow-wrap:anywhere]"}>
    <h2 className="text-xl font-bold">Score band</h2>
    <p>How many scores fall inside a target range? Start with P25 to P75, or set your own bounds.
      Tied scores can put more than half the sample in the middle range.</p>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1">Lower score
        <input className={csvSelect} value={low} onChange={e => setLow(e.target.value)}/>
      </label>
      <label className="grid min-w-0 gap-1">Upper score
        <input className={csvSelect} value={high} onChange={e => setHigh(e.target.value)}/>
      </label>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={open} onChange={e => toggle(e.target.checked)}/>Exclude both bounds
      </label>
      <button className={csvButton} onClick={() => preset(q1,q3)}>Use P25 to P75</button>
      <button className={csvButton} onClick={() => preset(min,max)}>Use full range</button>
    </div>
    {!band ? <p role="status">Enter ordered scores. Excluding bounds requires two distinct scores.</p> : <>
      <p role="status" className="font-semibold">{band.count} of {band.numeric} scores in band · {band.share_pct.toFixed(2)}%</p>
      <p>{band.below} below · {band.above} above · {band.ties_at_bounds} exactly on a bound</p>
      {band.count > 0 ? <dl className="grid grid-cols-3 gap-2 rounded-md bg-muted p-3">
        <div><dt>Lowest</dt><dd>{band.min}</dd></div>
        <div><dt>Band median</dt><dd>{band.median}</dd></div>
        <div><dt>Highest</dt><dd>{band.max}</dd></div>
      </dl> : <p>No scores matched. Widen the range or include the bounds.</p>}
      <button className={csvButton} onClick={() => saveReport(csv([band]),"score-band.csv")}>Save band CSV</button>
    </>}
  </section>;
}

function Frequencies({ data }: { data: Distribution }) {
  const [total, toggle] = useState(false);
  const rows = data.histogram.map(b => ({
    ...b, range: "[" + b.from + ", " + b.to + (b.inclusive_end ? "]" : ")"), share: b.share_pct.toFixed(2) + "%",
  }));
  const plot = rows.map(b => ({ Bin: "Bin " + b.bin, Frequency: b.count, Cumulative: b.cumulative_count }));
  return <section className={panel}>
    <h2 className="text-xl font-bold">Frequency distribution</h2>
    <p>Bins include their lower bound. Only the last includes its upper bound. Shares use numeric records only.
      Equal scores or indistinguishable boundaries can reduce the bin count.</p>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={total} onChange={e => toggle(e.target.checked)}/>Plot cumulative counts
    </label>
    <SquareSeries rows={plot} label="Bin" metric={total ? "Cumulative" : "Frequency"}/>
    <DataTable label="Score intervals" spec={histogram} rows={rows}/>
    <button className={csvButton} onClick={() => saveReport(csv(data.histogram), "distribution-bins.csv")}>Save bins CSV</button>
  </section>;
}

function Configure({ sheet }: { sheet: CsvSheet }) {
  const [options, set] = useState<Settings>({ field: sheet.headers.length - 1, marker: "", unique: false, bins: 10, factor: 1.5 });
  const { counts, data } = useMemo(() => distribution(sheet, options), [sheet, options]);
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose a sample</h2>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <KeySelect label="Numeric field" index={options.field} headers={sheet.headers} onSelect={field => set({ ...options, field })}/>
        <label className="grid min-w-0 gap-1">Missing values
          <select className={csvSelect} value={options.marker} onChange={e => set({ ...options, marker: e.target.value })}>
            {markers.map(m => <option key={m} value={m}>{m ? "Blanks and " + m : "Blanks only"}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Requested bins
          <select className={csvSelect} value={options.bins} onChange={e => set({ ...options, bins: binCounts[e.target.selectedIndex] })}>
            {binCounts.map(n => <option key={n}>{n}</option>)}
          </select>
        </label>
        <label className="grid min-w-0 gap-1">Outlier multiplier
          <select className={csvSelect} value={options.factor} onChange={e => set({ ...options, factor: e.target.value === "3" ? 3 : 1.5 })}>
            <option>1.5</option><option>3</option>
          </select>
        </label>
      </div>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" checked={options.unique} onChange={e => set({ ...options, unique: e.target.checked })}/>Remove exact repeated rows
      </label>
      <p role="status">{counts.numeric} numeric · {counts.missing} missing · {counts.other} other · {counts.skipped} {counts.skipped === 1 ? "repeat" : "repeats"} removed</p>
      <p className="text-sm">Use plain numbers. Padded codes, scientific notation and integers outside the safe range are excluded.
        The summary and bin reports include numerical bounds, which may identify individual scores in small samples.</p>
    </section>
    {data ? <>
      <Scores key={options.field} data={data}/>
      <Band key={[options.field,options.marker,options.unique].join(":")} data={data}/>
      <Frequencies data={data}/>
      <Trace key={JSON.stringify(options)} data={data}/>
    </> : <p role="status">No numeric scores. Choose another field or check your file.</p>}
  </>;
}

export default function CsvDistribution() {
  return <CsvSource example={practice} prompt="Practice scores ready. Try NA as missing and compare a score of 14." report={Configure}/>;
}
