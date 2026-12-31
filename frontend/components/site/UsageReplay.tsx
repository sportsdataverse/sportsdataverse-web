"use client";

import { useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { replay, replayCsv, sampleUsage, summarizeUsage } from "@lib/usageReplay";
import { readCsv } from "@lib/csvProfile";
import { control, panel, textLink } from "./PublicDataPage";
import UsageForecast from "./UsageForecast";

function Report({ series }: { series: ReturnType<typeof replay> }) {
  const r = summarizeUsage(series);
  return <>
    <div role="status" className="space-y-2">
      <h3 className="font-bold">{r.mean === null ? "No complete days" : r.mean.toFixed(1) + " attempts per full day"}</h3>
      <p>{r.partial} partial · {r.missing} missing · {series.outside} outside window.
        Peaks observed on {r.peakDays} of {r.observed} recorded days.</p>
      <p>Including partial days · {r.historical} historical · {r.exports} exports · {r.metadata} metadata.
        {" "}{r.gap} unsuccessful attempts, a possible retry cost.</p>
      <p>Above twice the median of at least two other full days on the same weekday · {r.spikes.join(", ") || "none flagged"}.</p>
    </div>
    <a className={textLink + " inline-flex min-h-11 items-center"} download="daily-usage.csv"
      href={"data:text/csv;charset=utf-8," + encodeURIComponent(replayCsv(series))}>Download masked daily totals (CSV)</a>
    <UsageForecast series={series} />
  </>;
}

export default function UsageReplay() {
  const [start, setStart] = useState("2026-01-01");
  const [reset, setReset] = useState("2026-02-01");
  const [file, choose] = useState<File>();
  const [result, show] = useState<ReturnType<typeof replay>>();
  const [error, warn] = useState("");
  const [busy, loading] = useState(false);

  return <details className={panel}>
    <summary className="cursor-pointer py-2 font-semibold">Replay daily usage</summary>
    <p>Use the January 2026 example or choose a local account CSV. Include only daily totals you can share.
      Extra columns such as key IDs are dropped. Nothing is uploaded.</p>
    <p>One row per UTC date (YYYY-MM-DD). Historical, exports and metadata count attempted calls and must add up to attempts.
      Give peak calls in one minute or leave blank if unknown. Set partial to true or false.
      Today always counts as partial. Omit unknown days and enter zero for idle days.</p>
    <button className={textLink + " min-h-11"} onClick={() => {
      const a = document.createElement("a");
      a.href = "data:text/csv;charset=utf-8," + encodeURIComponent(sampleUsage);
      a.download = "example-usage.csv";
      a.click();
    }}>Download sample usage (CSV)</button>
    <form onChange={() => { show(undefined); warn(""); }} onSubmit={async e => {
      e.preventDefault();
      loading(true);
      show(undefined);
      warn("");
      try { show(replay(file ? await readCsv(file) : sampleUsage, start, reset)); }
      catch (err) { warn(err instanceof Error ? err.message : "Could not read this file."); }
      finally { loading(false); }
    }}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="min-w-0">First day (UTC)<input required type="date" className={control} value={start} onChange={e => setStart(e.target.value)} /></label>
        <label className="min-w-0">Reset day (excluded)<input required type="date" className={control} value={reset} onChange={e => setReset(e.target.value)} /></label>
        <label className="min-w-0">Daily totals CSV (optional)<input type="file" className={control} accept=".csv" onChange={e => choose(e.target.files?.[0])} /></label>
        <button className={buttonVariants({ className: "min-h-11 self-end" })}>Normalize usage</button>
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}
    {result && <Report series={result} />}
  </details>;
}
