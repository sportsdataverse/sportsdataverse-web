import { useState } from "react";
import { Button } from "@components/ui/button";
import { control, panel, textLink } from "./PublicDataPage";
import type { Projection } from "@lib/projectForecast";
import { costFields, economics, economicsCsv, readCosts } from "@lib/projectEconomics";

const money = (amount: number) => amount.toLocaleString("en-US", { style: "currency", currency: "USD" });

export default function ProjectEconomics({ reports }: { reports: Projection[] }) {
  const [costs, set] = useState<ReturnType<typeof readCosts>>();
  const [message, warn] = useState("");
  const results = costs && reports.map(report => ({ report, estimate: economics(report, costs) }));
  return <section className={panel + " text-sm tabular-nums"}>
    <h2 className="text-xl font-semibold">Compare cost and time</h2>
    <p>Optional, local to this page. Estimate the time each project saves against your current workflow.
      Leave the hourly value blank for cash costs only. Only the cost download includes these inputs.</p>
    <form className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-3" onChange={() => { set(undefined); warn(""); }}
      onSubmit={e => {
        e.preventDefault();
        try { set(readCosts(new FormData(e.currentTarget))); }
        catch (err) { warn(err instanceof Error ? err.message : "Review the cost inputs."); }
      }}>
      {Object.entries(costFields).map(([key, [label, max, value]]) => <label key={key} className="grid min-w-0 gap-1">
        {label}
        <input className={control + " min-h-11 min-w-0 max-sm:text-base"} type="number" name={key}
          min="0" max={max} step={key === "hourly" || key === "extra" ? "0.01" : "1"} defaultValue={value}
          required={key !== "hourly"} autoComplete="off"/>
      </label>)}
      <Button type="submit">Compare planning costs</Button>
    </form>
    {message && <p role="alert">{message}</p>}
    {costs && results && <>
      <p role="status">{results[0].estimate.projectMonths} project-months modeled ·
        {" "}{costs.hourly === null ? "No hourly value supplied" : money(costs.hourly / 100) + " per hour"}</p>
      <p>One active project for one month is one project-month. Cash cost includes the full plan price
        and other monthly costs before taxes. Net time subtracts setup once and maintenance each month.
        Net value subtracts cash costs from the value of net time.</p>
      <p>Cost coverage is the first month when cumulative net value reaches zero or more after costs.
        Minutes needed is the minimum whole time saved per project each month to cover the entire period. With positive net time, the hourly value needed rounds up to the next cent.</p>
      <div className="grid items-start gap-3 sm:grid-cols-2">
        {results.map(({ report: { plan }, estimate: result }) => <div className="min-w-0 space-y-2 rounded-md border p-3" key={plan.name}>
          <h3 className="font-bold">{plan.label} · {plan.priceFrom && "from "}{money(plan.priceUsd)} per month</h3>
          <p>Cash cost · {plan.priceFrom && "from "}{money(result.committed)}</p>
          {!result.feasible ? <p>Shared usage exceeds capacity. Revise the schedule before comparing returns.</p> : <>
            <p>Per project-month · {plan.priceFrom && "from "}{money(result.unitCost!)}</p>
            <p>Net time · {result.minutes.toLocaleString("en-US")} minutes</p>
            {plan.priceFrom ? <p>Contract price required to estimate returns.</p> :
              result.net !== null && <>
                <p>Net value · {money(result.net)}</p>
                <p>Cost coverage · {result.payback !== null ? "month " + result.payback :
                  result.hasExpense ? "outside forecast" : "no modeled expense"}</p>
                {result.minimumRate !== null && <p>Hourly value needed · {money(result.minimumRate)}</p>}
                {result.minimum !== null && <p>Minutes needed · {result.minimum} per project-month</p>}
              </>}
          </>}
        </div>)}
      </div>
      <a className={textLink + " inline-flex min-h-11 items-center"} download="planning-costs.csv"
        href={"data:text/csv;charset=utf-8," + encodeURIComponent(economicsCsv(results, costs))}>Download costs with inputs (CSV)</a>
    </>}
  </section>;
}
