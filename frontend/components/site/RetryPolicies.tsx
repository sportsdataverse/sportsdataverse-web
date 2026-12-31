"use client";

import { useState } from "react";
import type { Scenario } from "@lib/responseDeck";
import { comparePolicies, initialPolicy } from "@lib/retryPolicy";
import { control, textLink } from "./PublicDataPage";

const fields = {
  attempts: "Maximum attempts", ceiling: "Backoff ceiling (ms)", seed: "Jitter seed",
  deadline: "Deadline (ms)", cancel: "Cancel at (ms, optional)",
};
const input = control + " min-w-0 min-h-11 max-sm:text-base";

export default function RetryPolicies({ scenario }: { scenario: Scenario }) {
  const [policy, set] = useState(initialPolicy);
  const result = comparePolicies(scenario, policy);
  return <section className="space-y-3 border-t pt-4" aria-labelledby="retry-policy">
    <h3 id="retry-policy" className="text-xl font-bold">Compare retry policies</h3>
    <p>Compare full jitter with fixed exponential waits starting at 500 ms. Server delays take priority.
      The attempt limit covers all pages, including the first request. Times start at zero.</p>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">Operation
        <select className={input} value={policy.method} onChange={e => set({ ...policy, method: e.target.value })}>
          <option value="GET">GET · read</option>
          <option value="POST">POST · write once</option>
        </select>
      </label>
      {(Object.keys(fields) as (keyof typeof fields)[]).map(k => <label key={k} className="grid min-w-0 gap-1 text-sm">
        {fields[k]}
        <input className={input} inputMode="numeric" value={policy[k]} onChange={e => set({ ...policy, [k]: e.target.value })} />
      </label>)}
    </div>
    {typeof result === "string" ? <p role="alert">{result}</p> : <>
      <div className="grid gap-4 sm:grid-cols-2" role="status">
        {[result.seeded, result.fixed].map((r, i) => <div className="border-l-2 border-primary pl-3 tabular-nums" key={i}>
          <h4 className="font-semibold">{i ? "No jitter" : "Seeded jitter"}</h4>
          <p>{r.attempts} attempts · {r.waitMs} ms waiting · {r.elapsedMs} ms total</p>
          <p>{r.reason} · {r.records} unique rows · {r.duplicates} repeats</p>
          <p>Next cursor · {r.checkpoint ?? "None"}</p>
          <ol className="text-sm">{r.events.map((event, j) => <li key={j}>
            +{event.atMs} ms · {event.status || "Offline"} · {event.outcome} · {event.accepted} new
          </li>)}</ol>
        </div>)}
      </div>
      <a className={textLink + " inline-flex min-h-11 items-center"} download="retry-transcript.json"
        href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify({ policy, ...result }, null, 2))}>
        Save recovery transcript (JSON)
      </a>
    </>}
  </section>;
}
