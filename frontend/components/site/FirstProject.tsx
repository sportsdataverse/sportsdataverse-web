"use client";
import { useState } from "react";
import Link from "next/link";
import { Button } from "@components/ui/button";
import { tutorialSample } from "@lib/publicTutorial";
import ResultTable from "./ResultTable";

export default function FirstProject({ enabled }: { enabled: boolean }) {
  const [limit, set] = useState(tutorialSample.length);
  const [ran, show] = useState(false);
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-bold">4. Start a private project</h2>
      <p>
        Choose how many archived games to compare, ordered by descending game
        ID. Running this example uses no API calls.
      </p>
      <label className="block">
        Games in preview
        <select
          value={limit}
          className="mx-3 min-h-11 rounded-md border bg-background px-3"
          onChange={(e) => {
            set(+e.target.value);
            show(false);
          }}
        >
          {tutorialSample.map((_, i) => (
            <option key={i} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
      </label>
      <Button className="min-h-11" onClick={() => show(true)}>
        Run archived example
      </Button>
      {ran && (
        <>
          <ResultTable
            rows={tutorialSample
              .slice(0, limit)
              .map((r) => ({
                ...r,
                "Home margin": r.home_score - r.away_score,
              }))}
          />
          {enabled ? (
            <Link
              prefetch={false}
              className="inline-flex min-h-11 items-center underline"
              href={"/workspace/tutorial?games=" + limit}
            >
              Continue with these filters in your workspace
            </Link>
          ) : (
            <p>Saving becomes available when account access opens.</p>
          )}
        </>
      )}
    </section>
  );
}
