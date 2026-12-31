"use client";

import { useState } from "react";
import { citations, draftStudy, exampleDraft, sections, type StudyManifest } from "@lib/studyManifest";
import { lintManifest } from "@lib/replayChecks";
import type { ResearchPlan } from "@lib/researchPlan";
import { buttonVariants } from "@components/ui/buttonVariants";
import { control, panel, textLink } from "./PublicDataPage";

const text = ["question", "population", "exclusions", "seed"] as const;
const labels = ["Research question", "Population · seasons, leagues and teams", "Exclusions and reasons", "Sampling seed (optional)"];

export default function StudyBrief({ plan }: { plan: ResearchPlan }) {
  const [draft, edit] = useState(exampleDraft);
  const [study, preview] = useState<StudyManifest>();
  const [issues, warn] = useState<string[]>([]);
  function reset() { preview(undefined); warn([]); }

  return <details className={panel}>
    <summary className="cursor-pointer py-2 font-semibold">Prepare a reproducible brief</summary>
    <p>Start with a fictional example or insert the checklist’s public inputs and hashes.
      Replace every example step and measure with your own before sharing.
      The manifest contains references and checkpoints. Your files stay local.</p>
    <button className={textLink + " min-h-11"} onClick={() => {
      reset();
      const ids = plan.sources.map((_, i) => "input-" + (i + 1));
      edit({ ...draft, question: "", population: "NBA · " + plan.title,
        inputs: plan.sources.map((s, i) => [ids[i], "ESPN via SportsDataverse", s.file, s.sha256].join(",")).join("\n"),
        steps: "inspect,1.0.0," + ids.join(" ") + ",", exclusions: "", measures: "", parameters: "", seed: "" });
    }}>Use checklist sources</button>
    <form className="space-y-3" onChange={reset} onSubmit={e => {
      e.preventDefault();
      reset();
      try {
        const next = draftStudy(draft);
        const errors = lintManifest(next);
        if (errors.length) warn(errors);
        else preview(next);
      } catch (err) { warn([err instanceof Error ? err.message : "Check the brief."]); }
    }}>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {text.map((k, i) => <label key={k} className="min-w-0">{labels[i]}
          <input className={control} value={draft[k]} maxLength={k === "question" ? 180 : 500}
            onChange={e => edit({ ...draft, [k]: e.target.value })} /></label>)}
      </div>
      <p>One CSV row per item, without headers. Give each source an input label and SHA-256 hash.
        Absolute file paths in the source column become the input label.
        Separate dependencies with spaces, use versions like 1.0.0 and set origin to default or override.
        Decimals specify rounding and tolerance uses the measure’s units.</p>
      {sections.map(([key, fields]) => <label className="block text-sm" key={key}>
        <b className="capitalize">{key}</b> · {fields.split(",").join(", ")}
        <textarea className={control + " font-mono"} spellCheck={false} maxLength={16000} rows={2}
          value={draft[key]} onChange={e => edit({ ...draft, [key]: e.target.value })} />
      </label>)}
      <button className={buttonVariants({ className: "min-h-11" })}>Preview brief</button>
    </form>
    {issues.length > 0 && <div role="alert" className="break-words">{issues.map((s, i) => <p key={i}>{s}</p>)}</div>}
    {study && <div className="space-y-2 break-words">
      <p role="status">Ready to review · {study.question}</p>
      <h3 className="font-semibold">Source citations</h3>
      {citations(study).map((s, i) => <p key={i}>{s}</p>)}
      <a className={textLink + " flex min-h-11 items-center"} download="study-manifest.json"
        href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(study, null, 2))}>Save replay manifest</a>
      <a className={textLink + " flex min-h-11 items-center"} download="citations.txt"
        href={"data:text/plain;charset=utf-8," + encodeURIComponent(citations(study).join("\n"))}>Save citations</a>
      <a className={textLink + " flex min-h-11 items-center"} href="/data/tools">Open replay checks</a>
    </div>}
  </details>;
}
