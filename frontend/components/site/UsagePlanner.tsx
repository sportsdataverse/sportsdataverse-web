"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { fmtCalls as fmt } from "@lib/tiers";
import { jobEstimate, jobSummary, type Snapshot } from "@lib/usagePlanner";

function countdown(minutes: number) {
  const d = Math.floor(minutes / 1440);
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`].filter(Boolean).join(" ");
}

function CopySummary({ text }: { text: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  return <div className="space-y-2">
    <Button className="min-h-11" type="button" variant="outline" onClick={copy}>Copy job summary</Button>
    <p role="status">{status === "copied" ? "Summary copied." : status === "manual" ? "Select the text below to copy the summary." : null}</p>
    {status === "manual" && <textarea aria-label="Job summary" className="w-full rounded-md border bg-background p-3" rows={6}
      readOnly value={text} onFocus={e => e.currentTarget.select()} />}
  </div>;
}

const labels = { runs: "Runs per day", pages: "Pages per run", days: "Active days" };

function JobPlanner({ s }: { s: Snapshot }) {
  const [fields, set] = useState({ runs: "1", pages: "1", days: String(s.days) });
  const parse = (v: string) => /^\d+$/.test(v) ? Number(v) : NaN;
  const job = { runs: parse(fields.runs), pages: parse(fields.pages), days: parse(fields.days) };
  const result = jobEstimate(s, job);
  const summary = result && jobSummary(s, job, result);
  return <details className="mt-3 border-t">
    <summary className="cursor-pointer py-3 font-semibold text-primary">Check a job against this budget</summary>
    <div className="space-y-4">
      <p>Use up to {s.days} UTC {s.days === 1 ? "day" : "days"}, including today. Count one call per page and assume all daily calls land in the same minute.</p>
      <div className="grid gap-3 sm:grid-cols-3">
        {(Object.keys(labels) as (keyof typeof labels)[]).map(key => (
          <label key={key} className="grid min-w-0 gap-1 font-medium">{labels[key]}
            <input className="min-h-11 w-full min-w-0 rounded-md border bg-background px-3 text-base"
              inputMode="numeric" value={fields[key]} onChange={e => set({ ...fields, [key]: e.target.value })}
              aria-invalid={!Number.isSafeInteger(job[key]) || job[key] < 1 || (key === "days" && job.days > s.days)} />
          </label>
        ))}
      </div>
      <div role="status" className="space-y-2 rounded-md bg-muted p-3 tabular-nums">
        {result ? <>
          <p><strong>{fmt(result.calls)} calls</strong> · {result.shortfall
            ? `Short by ${fmt(result.shortfall)} calls`
            : `${fmt(s.left - result.calls)} calls left after this job`}</p>
          <p>The monthly balance covers {fmt(result.affordable)} whole runs at this page count.</p>
          <p>Peak of {fmt(result.peak)} calls in one minute. {s.rate === null
            ? "Rate limit unknown. Check it before running."
            : `${result.burst ? "Above" : "Within"} your limit of ${fmt(s.rate)} calls per minute.`}</p>
          {result.maxRuns < job.runs && <p className="font-medium">{result.maxRuns > 0
            ? `Reduce to ${fmt(result.maxRuns)} runs per day to stay within known limits.`
            : s.left === 0 ? "Wait for the quota reset."
            : result.affordable < job.days ? "Use fewer pages or fewer active days to fit the remaining quota."
            : "Spread each run over multiple minutes or reduce the page count."}</p>}
        </> : <p>Enter positive whole numbers and up to {s.days} active days. Reduce very large totals to get an estimate.</p>}
      </div>
      <p className="text-muted-foreground">This estimate excludes retries, key limits and other traffic. It doesn’t reserve calls or schedule a job.</p>
      {summary && <CopySummary key={summary} text={summary} />}
    </div>
  </details>;
}

export default function UsagePlanner({ snapshot: s }: { snapshot: Snapshot }) {
  return <div className="space-y-2 break-words tabular-nums">
    <p><strong>{fmt(s.left)} calls left</strong>{s.excess > 0 ? ` · ${fmt(s.excess)} over quota` : null}
      {s.left > 0 ? ` · Budget ${fmt(s.daily)} per UTC day including today` : ". Quota exhausted."}</p>
    <p className="text-muted-foreground">As of {s.asOf} UTC · Reset in {countdown(s.minutesLeft)} on {s.reset} at 00:00 UTC. Reload for current usage.</p>
    {s.left > 0 && (s.pace ? <p>
      Averaging {fmt(s.pace.perDay)} calls per day this month puts demand near {fmt(s.pace.projected)} calls by reset.
      {" "}<strong>{s.pace.runsOut ? `You may run out around ${s.pace.runsOut} UTC.` : "On track to stay within quota."}</strong>
      {" "}This assumes steady use across all keys and may underestimate a midmonth start.
    </p> : <p>Forecast unavailable. Estimates need at least 24 hours of the UTC month.</p>)}
    <JobPlanner s={s} />
  </div>;
}
