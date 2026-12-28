"use client";
import { useState } from "react";
import { RunStudy, download, control } from "./RunStudy";
import { unlocked } from "@lib/studies/shared";
import { baseline, leakage, reconcile } from "@lib/studies/verification";
import {
  sensitivity,
  gaps,
  improvement,
  cohorts,
} from "@lib/studies/comparison";
import { citation, releases } from "@lib/studies/citations";
import { Button } from "@components/ui/button";

import { fieldPosition, clock, punts } from "@lib/studies/football";
import { runs, shotMap, fouls } from "@lib/studies/basketball";
const choices = [
  reconcile,
  leakage,
  baseline,
  sensitivity,
  improvement,
  gaps,
  cohorts,
  fieldPosition,
  clock,
  punts,
  runs,
  shotMap,
  fouls,
];
function Citations({ revision }: { revision?: string }) {
  const [hash, set] = useState(revision ?? releases[0].digest);
  const item = citation(hash);
  return (
    <details
      className="min-w-0 space-y-3 rounded-xl border bg-card p-4"
      open={revision !== undefined}
    >
      <summary className="cursor-pointer py-3 font-semibold">
        Cite a public NBA season
      </summary>
      <label className="block">
        Approved rebounds recipe
        <select
          value={hash}
          className={control}
          onChange={(e) => set(e.target.value)}
        >
          {!item && <option value={hash}>Unknown revision</option>}
          {releases.map((r) => (
            <option key={r.digest} value={r.digest}>
              {r.file} · {r.digest.slice(0, 12)}
            </option>
          ))}
        </select>
      </label>
      {item ? (
        <>
          <pre className="whitespace-pre-wrap break-all text-sm">
            {item.text}
          </pre>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              className="min-h-11"
              onClick={() => download(item.text, "rebounds.txt")}
            >
              Plain text
            </Button>
            <Button
              className="min-h-11"
              onClick={() => download(item.bib, "rebounds.bib")}
            >
              BibTeX
            </Button>
            <a className="underline py-3" href={item.file}>
              Get verified CSV
            </a>
            <a className="underline py-3" href={item.path}>
              Reopen recipe
            </a>
          </div>
          <p>
            Only reviewed releases appear here. If the original bytes change the
            download fails verification. No private filters are shared.
          </p>
        </>
      ) : (
        <p role="alert">
          That revision is unavailable. Choose a reviewed season to create a new
          citation.
        </p>
      )}
    </details>
  );
}

export default function StudyDesk({
  tier,
  revision,
}: {
  tier: string;
  revision?: string;
}) {
  const [title, select] = useState("");
  const current = choices.find(
    (s) => s.title === title && unlocked(tier, s.level),
  );
  return (
    <div className="space-y-5">
      <Citations revision={revision} />
      <label className="block">
        Select a study
        <select
          className={control}
          value={title}
          onChange={(e) => select(e.target.value)}
        >
          <option value="">Choose a method</option>
          {choices.map((s) => (
            <option
              key={s.title}
              disabled={!unlocked(tier, s.level)}
              value={s.title}
            >
              {s.title} · {s.level}
            </option>
          ))}
        </select>
      </label>
      <p>
        Examples are fictional. Paste only authorized historical records, up to
        400,000 characters. Analysis stays in this tab. Changing studies clears
        your input.
      </p>
      {current && <RunStudy key={title} study={current} />}
    </div>
  );
}
