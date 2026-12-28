"use client";
import { useId, useState } from "react";
import { z } from "zod";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import { type StudyOutput, type Study, unlocked } from "@lib/studies/shared";
import { baseline, leakage, reconcile } from "@lib/studies/verification";
import {
  sensitivity,
  gaps,
  improvement,
  cohorts,
} from "@lib/studies/comparison";
import { citation, releases } from "@lib/studies/citations";
import { Button } from "@components/ui/button";
import ResultTable from "./ResultTable";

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
const control =
  "block min-h-11 w-full min-w-0 rounded-md border bg-card px-3 py-2 text-base";
function download(text: string, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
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

function Output({ result }: { result: StudyOutput }) {
  const section = useId();
  return (
    <div className="min-w-0 space-y-4">
      <p className="font-medium" role="status">
        {result.note}
      </p>
      {result.maps && (
        <div className="grid gap-4 md:grid-cols-2">
          {result.maps.map((map) => (
            <figure key={map.name}>
              <figcaption>{map.name} · attempt counts</figcaption>
              <svg
                viewBox="0 0 190 100"
                className="w-full border bg-card"
                aria-hidden="true"
              >
                <path
                  d="M95 0V100M0 34H38V66H0M190 34H152V66H190"
                  fill="none"
                  stroke="currentColor"
                  opacity="0.35"
                />
                {map.cells.map((c) => (
                  <g
                    transform={
                      "translate(" +
                      (c.x * 10 + 5) +
                      " " +
                      (95 - c.y * 10) +
                      ")"
                    }
                    key={c.x + "-" + c.y}
                  >
                    <path
                      d={squarePath(9.6)}
                      fill="currentColor"
                      opacity={
                        c.intensity > 0.45
                          ? 0.7 + c.intensity * 0.3
                          : 0.13 + c.intensity * 0.35
                      }
                    />
                    <text
                      textAnchor="middle"
                      y={1.7}
                      fontSize={c.count > 999 ? 3 : c.count > 99 ? 4 : 5.5}
                      className={
                        c.intensity > 0.45 ? "fill-card" : "fill-foreground"
                      }
                    >
                      {c.count}
                    </text>
                  </g>
                ))}
              </svg>
            </figure>
          ))}
        </div>
      )}
      {!!result.marks?.length && (
        <svg
          aria-hidden="true"
          viewBox="0 0 190 105"
          className="w-full max-w-lg rounded-lg border bg-card"
        >
          {result.marks.map(({ x, y, label, side }, i) => (
            <g key={i}>
              <path
                d={squarePath(side ?? 4)}
                transform={"translate(" + x + " " + y + ")"}
                className="fill-primary"
              >
                <title>{label}</title>
              </path>
              {!side && (
                <text x="104" y={y + 2} fontSize="6" fill="currentColor">
                  {label.slice(0, 22)}
                </text>
              )}
            </g>
          ))}
        </svg>
      )}
      {result.download !== undefined && (
        <Button
          className="min-h-11"
          onClick={() =>
            download(
              JSON.stringify(result.download, null, 2),
              "study-results.json",
            )
          }
        >
          Download reviewed rows
        </Button>
      )}
      {result.tables.length > 1 && (
        <nav aria-label="Study results" className="flex flex-wrap gap-x-5">
          {result.tables.map((t, i) => (
            <a
              key={t.title}
              href={"#" + section + "-" + i}
              className="inline-flex min-h-11 items-center underline"
            >
              {t.title}
            </a>
          ))}
        </nav>
      )}
      {result.tables.map((t, i) => (
        <section
          key={t.title}
          id={section + "-" + i}
          tabIndex={-1}
          className="min-w-0 scroll-mt-28 space-y-2"
        >
          <h3 className="font-semibold">{t.title}</h3>
          <ResultTable rows={t.rows} />
        </section>
      ))}
    </div>
  );
}
export function RunStudy({ study }: { study: Study }) {
  const example = JSON.stringify(study.example, null, 2);
  const [text, set] = useState(example);
  const [result, show] = useState<StudyOutput>();
  const [error, warn] = useState("");
  function edit(s: string) {
    set(s);
    show(undefined);
    warn("");
  }
  function run() {
    try {
      show(study.run(JSON.parse(text)));
      warn("");
    } catch (e) {
      const issue = e instanceof z.ZodError ? e.issues[0] : null;
      warn(
        issue
          ? "Check " +
              (issue.path.join(".") || "the input") +
              ". " +
              issue.message
          : e instanceof SyntaxError
            ? "Check the JSON syntax."
            : e instanceof Error
              ? e.message
              : "Review your inputs.",
      );
    }
  }
  return (
    <section className="min-w-0 space-y-3">
      <h2 className="text-xl font-semibold">{study.title}</h2>
      <p>{study.guide}</p>
      <label className="block">
        Study data · JSON
        <textarea
          className={control + " h-52 font-mono"}
          spellCheck={false}
          maxLength={400000}
          value={text}
          onChange={(e) => edit(e.target.value)}
          aria-invalid={!!error}
        />
      </label>
      <div className="flex flex-wrap gap-3">
        <Button className="min-h-11" onClick={run}>
          Run study
        </Button>
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => edit(example)}
        >
          Restore example
        </Button>
      </div>
      {error && (
        <p role="alert" className="break-words">
          {error}
        </p>
      )}
      {result && <Output result={result} />}
    </section>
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
