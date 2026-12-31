"use client";

import { useState } from "react";
import { clock, scenarios } from "@lib/responseDeck";
import { control, panel } from "./PublicDataPage";
import RetryPolicies from "./RetryPolicies";

export default function ResponseDeck() {
  const [index, choose] = useState(0);
  const scenario = scenarios[index];
  return <details className={panel}>
    <summary className="cursor-pointer py-2 font-semibold">Simulate API responses</summary>
    <p>Fictional requests begin at {clock}. Choose a sequence to test a recovery policy.</p>
    <label className="block">Response scenario
      <select className={control} value={index} onChange={e => choose(Number(e.target.value))}>
        {scenarios.map((s, i) => <option key={s.label} value={i}>{s.label}</option>)}
      </select>
    </label>
    <ol className="divide-y text-sm" aria-label="Scripted responses">
      {scenario.steps.map((step, i) => <li key={i} className="py-2">
        <strong>{i + 1}. {step.status || "Offline"} · {step.ms} ms</strong> · {step.explanation}
        {step.cursor && " Next cursor " + step.cursor + "."}
      </li>)}
    </ol>
    <RetryPolicies key={index} scenario={scenario} />
  </details>;
}
