"use client";

import { useState } from "react";
import { personas } from "@lib/accessScenarios";
import { comparePersonas, destinations, scenarioLink, type readPair } from "@lib/personaComparison";
import type { Readiness } from "@lib/planFit";

const control = "min-w-0 max-w-full min-h-11 rounded-md border px-2 bg-background";
type Pair = ReturnType<typeof readPair>;

function Share({ url }: { url: string }) {
  const [state, setState] = useState<"ready" | "pending" | "manual" | "copied">("ready");
  async function copy() {
    setState("pending");
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("manual");
    }
  }
  return <div className="space-y-2">
    <button className={control} disabled={state === "pending"} onClick={copy}>Copy scenario link</button>
    <p role="status" className="text-sm">{state === "copied" ? "Link copied. " : ""}
      Only public persona labels and the destination are included. Administrators can open this link.</p>
    {state === "manual" && <input aria-label="Scenario link" className={control + " w-full"} readOnly value={url}
      onFocus={e => e.currentTarget.select()} />}
  </div>;
}

export default function PersonaComparison({ initial, readiness }: { initial: Pair; readiness: Readiness }) {
  const [pair, setPair] = useState(initial);
  const [differences, setDifferences] = useState(false);
  const { categories, rows } = comparePersonas(pair, readiness, differences);
  const url = scenarioLink(pair);
  const sides = ["left", "right"] as const;
  const names = sides.map(key => personas.find(p => p.id === pair[key])!.label);
  return <section id="personas" className="mt-8 grid min-w-0 scroll-mt-24 gap-4 border-t pt-6 [overflow-wrap:anywhere]">
    <h2 className="text-xl font-bold">Compare modeled visitors</h2>
    <p>These scenarios assume valid licenses and quota. Scale, organization roles and seat changes are
      simulations. Availability notes use the current service flags. No account, permission or flag changes.</p>
    <div className="grid gap-3 lg:grid-cols-3">
      {sides.map((key, i) => <label key={key} className="grid min-w-0 gap-1">Visitor {i + 1}
        <select value={pair[key]} className={control} onChange={e => setPair({ ...pair, [key]: e.target.value })}>
          {personas.map(p => <option value={p.id} key={p.id}>{p.label}</option>)}
        </select>
      </label>)}
      <label className="grid min-w-0 gap-1">Destination
        <select value={pair.route} className={control} onChange={e => setPair({ ...pair, route: e.target.value })}>
          {destinations.map(route => <option key={route}>{route}</option>)}
        </select>
      </label>
    </div>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" checked={differences} onChange={e => setDifferences(e.target.checked)} />
      Differences only
    </label>
    <p role="status">Differences by category · {categories.map(c =>
      c.category + " " + c.changed + " of " + c.total).join(" · ")}</p>
    {!rows.length ? <p>These visitors have the same modeled access here.</p> :
      <ul className="divide-y rounded-lg border">
        {rows.map(({ action, results }) => <li key={action.id} className="grid grid-cols-2 gap-3 p-3 lg:grid-cols-3">
          <h3 className="col-span-full font-semibold lg:col-span-1">{action.label}</h3>
          {results.map((result, i) => <div key={i} className="min-w-0 text-sm">
            <p>{names[i]}</p>
            <strong>{result.allowed ? "Included" : "Unavailable"}</strong>
            {!result.allowed && <p>{result.reason}</p>}
            {result.hold && <p>Currently held · {result.hold}</p>}
          </div>)}
        </li>)}
      </ul>}
    <Share key={url} url={url} />
  </section>;
}
