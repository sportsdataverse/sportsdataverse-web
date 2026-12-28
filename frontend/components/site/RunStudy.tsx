"use client";
import { useId, useState } from "react";
import { z } from "zod";
import { squarePath } from "@sportsdataverse/sdvplot/bins";
import { type StudyOutput, type Study } from "@lib/studies/shared";
import { Button } from "@components/ui/button";
import ResultTable from "./ResultTable";

export const control =
  "block min-h-11 w-full min-w-0 rounded-md border bg-card px-3 py-2 text-base";
export function download(text: string, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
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
