"use client";

import { useState } from "react";
import { scaleLimits } from "@lib/planCatalog";
import { fmtCalls } from "@lib/tiers";
import { estimateHistorical, expectedAccess, samplePage, type HistoricalRead } from "@lib/queryLimits";

export default function QueryLimits(read: HistoricalRead) {
  return <Limits key={JSON.stringify(read)} {...read} />;
}

function Limits(read: HistoricalRead) {
  const [after, resume] = useState<string | null>(null);
  const page = samplePage(read, after);
  const { rows, units, requests } = estimateHistorical(read);
  const record = { simulation: true, schema: "a840507", read, expectedAccess };
  return <section className="min-w-0 space-y-3 border-t py-4" aria-labelledby="query-limits">
    <h3 className="font-bold" id="query-limits">Scale query limits · simulation</h3>
    <p>At ${scaleLimits.priceUsd}/month, this example uses {fmtCalls(rows)} of {fmtCalls(scaleLimits.maxRows)} possible rows
      per request. The estimate counts {read.first} nodes{read.count && " plus 1,000 rows for totalCount"}.</p>
    <p>{units} monthly {units === 1 ? "unit" : "units"} per request, rounding up per 1,000 rows.
      A fresh {fmtCalls(scaleLimits.monthlyCalls)}-call allowance covers {fmtCalls(requests)} such requests.
      The minute limit counts requests separately, up to {scaleLimits.perMinute} per minute.</p>
    <p>Depth 3 of 8 · <code className="break-all">{read.root}.nodes.season</code>.
      Repeating <code>season</code> under a second name like <code>year: season</code> returns both keys on each node.
      This estimate covers only the fixed query above.</p>
    <details>
      <summary className="cursor-pointer py-3 font-semibold">Compare partial data and resume a sample page</summary>
      <div className="space-y-2">
        <p>Compare the first row on each synthetic page with its REST fields. Set first to 1 to try the local cursor.</p>
        <p>REST · <code className="break-all">{JSON.stringify(page.rest)}</code></p>
        <div role="status">
          <p>Usable GraphQL data · <code className="break-all">{JSON.stringify(page.node)}</code></p>
          <p>Field errors · {page.errors.map(e => e.path.join(".") + " — " + e.message).join(", ") || "None"}</p>
          <p>{page.cursor ? "Next cursor · " + page.cursor : "End of sample"}</p>
        </div>
        {(after || page.cursor) && <button type="button" className="min-h-11 underline" onClick={() => resume(page.cursor)}>
          {page.cursor ? "Resume with sample cursor" : "Return to first page"}
        </button>}
      </div>
    </details>
    <p>Expected permissions with verified features, subject to rollout controls. This simulation grants no access.</p>
    <ul>{expectedAccess.map(row => <li key={row.plan}>{row.plan} · historical {row.historical ? "yes" : "no"} · live {row.live ? "yes" : "no"}</li>)}</ul>
    <a className="inline-flex min-h-11 items-center underline" download="historical-access.json"
      href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(record, null, 2))}>
      Save expected access by plan</a>
  </section>;
}
