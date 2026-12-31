"use client";

import { useEffect, useRef, useState } from "react";
import { buttonVariants } from "@components/ui/buttonVariants";
import { bootstrap, cap, minimum, seed, type IntervalReport, type Study } from "@lib/relationshipBootstrap";

const button = buttonVariants({ className: "min-h-11" });

function Result({ name, result }: { name: string; result: IntervalReport["full"] }) {
  return <div>
    <strong>{name} · Pearson r {result.estimate?.toFixed(3) ?? "undefined"}</strong>
    <p>{result.interval ? "95% interval " + result.interval.map(n => n.toFixed(3)).join(" to ") : "Interval unavailable"}
      {" "}· {result.valid} valid · {result.undefinedCount} undefined</p>
  </div>;
}

function Run({ study }: { study: Study }) {
  const [count, setCount] = useState("1000");
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<IntervalReport | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function cancel() {
    window.clearTimeout(timer.current);
    setProgress(null);
    setCancelled(true);
  }

  function start() {
    setProgress(0);
    setResult(null);
    setCancelled(false);
    const simulation = bootstrap(study, Number(count));
    function advance() {
      const step = simulation.next();
      if (step.done) {
        setProgress(null);
        setResult(step.value);
      } else {
        setProgress(step.value);
        timer.current = window.setTimeout(advance, 16);
      }
    }
    timer.current = window.setTimeout(advance, 16);
  }

  const running = progress !== null;
  const n = Number(count);
  const valid = Number.isSafeInteger(n) && n >= minimum;
  const excluded = study.unit === "team" ? study.exclude : "game " + study.exclude;

  return <div className="space-y-3">
    <p>{study.year} · X {study.x} · Y {study.y} · {study.clusters.length} {study.unit}s</p>
    <p>{study.population}</p>
    {study.unit === "game" && <p>The two scores appear from both team perspectives. Each draw keeps those two rows
      together. This example uses the schedule, independent of the team filters.</p>}
    <p>Comparison exclusion · {excluded}</p>
    <div className="flex flex-wrap items-end gap-3">
      <label className="grid gap-1">Draws per sample
        <input className="min-h-11 w-36 rounded-md border bg-background px-3 text-base" type="number" min={minimum}
          value={count} disabled={running} onChange={e => {
            setCount(e.target.value);
            setResult(null);
            setCancelled(false);
          }}/>
      </label>
      <button className={button} type="button" disabled={!running && !valid} onClick={running ? cancel : start}>
        {running ? "Cancel simulation" : "Run bootstrap"}
      </button>
    </div>
    <p role="status">{!valid ? "Enter a whole number of at least 100." :
      (n > cap ? "Capped at " + cap + " draws. " : "") + (running ? progress + " draws complete." :
        cancelled ? "Simulation cancelled. Original correlations are unchanged." :
        result ? result.iterations + " draws complete." : "Ready to resample.")}</p>
    {result && <>
      <Result name="Full sample" result={result.full}/>
      <Result name="After exclusion" result={result.omitted}/>
      <a className="inline-flex min-h-11 items-center font-semibold underline" download={"nba-uncertainty-" + study.year + ".json"}
        href={"data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(result, null, 2))}>
        Download uncertainty (JSON)
      </a>
    </>}
  </div>;
}

export default function Uncertainty({ choices }: { choices: Study[] }) {
  const [index, setIndex] = useState(0);
  if (!choices.length) return null;
  return <section id="uncertainty" className="space-y-3 border-t pt-4 text-sm [overflow-wrap:anywhere]">
    <h3 className="text-lg font-bold">Resample a correlation</h3>
    <p>Omitting a team or game describes sensitivity. The 95% percentile bootstrap interval illustrates sampling
      uncertainty under independent draws of whole units with replacement. Teams share opponents and games can share
      teams, so the interval is illustrative. Each interval needs {minimum} valid draws. Seed {seed} · Limit {cap} draws.</p>
    <label className="grid gap-1">Resampling unit
      <select className="min-h-11 w-full rounded-md border bg-background px-2 text-base" value={index}
        onChange={e => setIndex(Number(e.target.value))}>
        {choices.map((study, i) => <option key={study.unit} value={i}>
          {study.unit === "team" ? "Team · plotted measures" : "Game · paired scores"}
        </option>)}
      </select>
    </label>
    {choices.every(c => c.unit !== "team") && <p>Choose an eligible team to resample the plotted measures.</p>}
    <Run key={index} study={choices[index]}/>
  </section>;
}
