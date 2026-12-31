"use client";

import { useState } from "react";
import type { tutorialSample } from "@lib/publicTutorial";
import { compareSample, maxSample } from "@lib/compareSample";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel } from "@components/site/PublicDataPage";

export default function CompareSample({ sample }: { sample: typeof tutorialSample }) {
  const [text, setText] = useState("");
  const [result, show] = useState<ReturnType<typeof compareSample> | null>(null);
  function edit(next: string) { setText(next); show(null); }
  return <section aria-labelledby="check-sample" className={panel}>
    <h2 className="text-xl font-bold" id="check-sample">Compare your response with the archive</h2>
    <p>Paste only public game data, never a key or headers. This browser compares the first page by date and both team names, then checks row order and scores. Extra fields are ignored.</p>
    <label className="block">Response JSON or data array
      <textarea className={control + " min-h-32 font-mono max-sm:text-base"} spellCheck={false} autoComplete="off"
        value={text} maxLength={maxSample + 1} onChange={e => edit(e.target.value)} />
    </label>
    <div className="flex flex-wrap gap-3">
      <button className={buttonVariants({ className: "min-h-11" })} onClick={() => show(compareSample(text, sample))}>Check response</button>
      <button className={buttonVariants({ variant: "outline", className: "min-h-11" })} onClick={() => edit(JSON.stringify({ data: sample }, null, 2))}>Load archived JSON</button>
      <button className={buttonVariants({ variant: "outline", className: "min-h-11" })} onClick={() => edit("")}>Clear response</button>
    </div>
    <div role="status">
      {typeof result === "string" ? result : result && <>
        <p>{result.matches} of 3 games identified. {result.differences.length ? "Check for corrections or a different page." : "Order and scores match."}</p>
        <ul className="list-disc pl-5">{result.differences.map(item => <li key={item}>{item}</li>)}</ul>
      </>}
    </div>
  </section>;
}
