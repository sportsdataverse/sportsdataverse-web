"use client";

import { useState } from "react";
import { assumptions, columns, compareExtraction, settings, type Estimates, type ExtractionPlan } from "@lib/extraction";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel } from "./PublicDataPage";
import SquareSeries from "./SquareSeries";

const inputs = Object.keys(settings) as (keyof Estimates)[];
const labels = Object.keys(columns) as (keyof typeof columns)[];

export default function ExtractionPlanner({ plans }: { plans: ExtractionPlan[] }) {
  const [result, show] = useState<ReturnType<typeof compareExtraction>>();
  const [message, warn] = useState("");
  const [index, choose] = useState(0);
  return <details className={panel}>
    <summary className="cursor-pointer py-2 font-semibold">Compare extraction methods</summary>
    <p>Estimate a public dataset transfer. Replace example network values with your measurements.
      The filtered API reads up to 1,000 rows per request. Paged export assumes one setup request
      and up to 10,000 rows per page. Both respect the plan row cap.</p>
    <form className="space-y-4" onChange={() => { show(undefined); warn(""); }} onSubmit={event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const values = Object.fromEntries(inputs.map(k => [k, data.get(k) === "" ? NaN : Number(data.get(k))])) as Estimates;
      try { show(compareExtraction(plans[index], values, labels.filter(k => data.has(k)))); }
      catch (err) { warn(err instanceof Error ? err.message : "Check the inputs."); }
    }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label>Modeled plan<select className={control} value={index} onChange={e => choose(Number(e.target.value))}>
          {plans.map((plan, i) => <option key={plan.label} value={i}>{plan.label}</option>)}
        </select></label>
        {inputs.map(k => <label key={k} className="min-w-0">{settings[k][0]}
          <input type="number" name={k} className={control} defaultValue={assumptions[k]} /></label>)}
      </div>
      {!plans[index].bulkExport && <p>Paged export excluded for {plans[index].label}.</p>}
      <fieldset className="flex flex-wrap gap-x-4">
        <legend className="font-semibold">Projected columns · estimated bytes per row</legend>
        {labels.map(k => <label className="flex min-h-11 items-center gap-2" key={k}>
          <input type="checkbox" name={k} defaultChecked={k !== "notes"} />{k} ({columns[k]})</label>)}
      </fieldset>
      <button className={buttonVariants({ className: "min-h-11" })}>Compare transfers</button>
    </form>
    {message && <p role="alert">{message}</p>}
    {result && <div className="space-y-3" role="status">
      <p>Fastest at minimum · {result.initial.label}. {result.change
        ? "First switch at " + result.change.row + " rows to " + result.change.label + "."
        : "No switch in range."} Fastest at maximum · {result.final.label}. Ties favor the first listed method.</p>
      <h3 className="font-semibold">Maximum result · {result.width} projected bytes per row</h3>
      <SquareSeries metric="Estimated ms" label="mode" rows={result.estimates.map(m => ({
        mode: m.label, "Estimated ms": Number(m.total.toFixed(3)),
      }))} />
      {result.estimates.map(m => <p key={m.label} className="text-sm">
        <b>{m.label}</b> · {m.pages} pages · {m.metadata} metadata bytes · {m.wire} compressed vs {m.raw} raw bytes.
        {" "}{m.roundTrip} ms round trips + {m.transfer.toFixed(3)} ms compressed transfer.
        {" "}Payload memory · {m.buffered} bytes buffered vs {m.streamed} streamed.
      </p>)}
      <p className="text-sm">The open archive includes all columns and {result.unused} unused rows at maximum. Streaming uses a 64 KiB buffer.
        Estimates omit application memory, parsing, processing and rate-limit delays.</p>
    </div>}
  </details>;
}
