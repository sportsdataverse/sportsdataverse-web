"use client";
import { useState } from "react";
import { Button } from "@components/ui/button";
import { grade, lessonLink, lessons } from "@lib/coursePack";
import ResultTable from "./ResultTable";

export default function CoursePack({ release }: { release: string }) {
  const lesson = lessons.find((x) => x.hash === release);
  const [wins, first] = useState("");
  const [margin, second] = useState("");
  const [message, say] = useState("");
  const [status, tell] = useState("");
  if (!lesson)
    return (
      <p role="alert">
        This release is unavailable. Ask your instructor for an updated link.
      </p>
    );
  const path = lessonLink(lesson.hash);
  const answers = JSON.stringify(
    { season: lesson.season, release: lesson.hash, wins, margin },
    null,
    2,
  );
  const field =
    "min-h-11 min-w-0 rounded-md border bg-background px-3 text-base";
  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <label className="grid gap-2">
          NBA season
          <select
            className={field}
            value={lesson.hash}
            onChange={(e) => location.assign(lessonLink(e.target.value))}
          >
            {lessons.map((l) => (
              <option key={l.hash} value={l.hash}>
                {l.season}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="outline"
          className="min-h-11"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                new URL(path, location.origin).href,
              );
              tell("Copied the exercise without answers.");
            } catch {
              tell("Copy the exercise link below.");
            }
          }}
        >
          Copy class link
        </Button>
        <a href={path} className="inline-flex min-h-11 items-center underline">
          Exercise link
        </a>
      </div>
      <p role="status">{status}</p>
      <h2 className="text-xl font-semibold">Home advantage in four games</h2>
      <p>
        Use these four published scores from {lesson.season}. A small sample
        cannot establish a season-wide trend. Release{" "}
        <code className="break-all">{lesson.hash}</code>
      </p>
      <ResultTable rows={lesson.games} />
      <form
        autoComplete="off"
        className="grid gap-4 rounded-lg border p-5"
        onChange={() => say("")}
        onSubmit={(e) => {
          e.preventDefault();
          say(grade(lesson, wins, margin));
        }}
      >
        <h3 className="text-lg font-semibold">Private worksheet</h3>
        <p>
          Answers stay in this tab. Download them before refreshing or changing
          seasons. The class link always opens an empty worksheet.
        </p>
        <label className="grid gap-2">
          1. How many home teams won?
          <input
            className={field}
            value={wins}
            maxLength={1}
            inputMode="numeric"
            onChange={(e) => first(e.target.value)}
          />
        </label>
        <label className="grid gap-2">
          2. What was the average home margin (home points minus away points)?
          <input
            className={field}
            value={margin}
            maxLength={7}
            onChange={(e) => second(e.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-4">
          <Button className="min-h-11">Check answers</Button>
          <a
            href={
              "data:application/json;charset=utf-8," +
              encodeURIComponent(answers)
            }
            download={"worksheet-" + lesson.season + ".json"}
            className="inline-flex min-h-11 items-center underline"
          >
            Download my answers
          </a>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => {
              first("");
              second("");
              say("Answers cleared.");
            }}
          >
            Clear answers
          </Button>
        </div>
        <p role="status">{message}</p>
      </form>
    </section>
  );
}
