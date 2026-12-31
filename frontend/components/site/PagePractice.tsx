"use client";

import { useState } from "react";
import { exercise, recovery, nextRead, pageCount, practiceLog, progress, teams, validatePage } from "@lib/pagePractice";
import { csv } from "@lib/workspaceQuery";
import { buttonVariants } from "@components/ui/buttonVariants";
import TutorialTable from "./TutorialTable";

const input = "min-h-11 min-w-0 w-full rounded-md border bg-background p-2 text-base";
const primary = buttonVariants({ className: "min-h-11 cursor-pointer" });
const button = buttonVariants({ variant: "outline", className: "min-h-11 cursor-pointer" });
const panel = "min-w-0 space-y-3 rounded-xl border bg-card p-4";
const actions = "flex flex-wrap gap-2";

export default function PagePractice() {
  const [team, setTeam] = useState("");
  const [close, setClose] = useState(false);
  return <>
    <section className={panel}>
      <h2 className="text-xl font-bold">Choose a challenge</h2>
      <p>Collect every matching game within a fixed number of successful reads.
        Each fictional team plays every other team twice. Changing a filter starts a fresh run.</p>
      <div className="flex flex-wrap items-end gap-x-6">
        <label className="grid gap-1 font-medium">Team
          <select className={input} value={team} onChange={e => setTeam(e.target.value)}>
            <option value="">All six teams</option>
            {teams.map(t => <option key={t}>{t}</option>)}
          </select>
        </label>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={close} onChange={e => setClose(e.target.checked)} />
          Games decided by 3 points or fewer
        </label>
      </div>
    </section>
    <Run key={team + close} task={exercise(team, close)} />
  </>;
}

function Run({ task }: { task: ReturnType<typeof exercise> }) {
  const [entries, setEntries] = useState<ReturnType<typeof nextRead>>([]);
  const [offset, setOffset] = useState("0");
  const [limit, setLimit] = useState("6");
  const state = progress(task, entries);
  const { seen, left, last, complete, blocked, finished, missing, suggested } = state;
  const page = validatePage(offset, limit, task.rows.length);
  const estimate = page && pageCount(missing, page.limit);
  const plan = recovery(task, entries);
  const collected = task.rows.filter(g => seen.has(g.id));

  function read(wait: boolean) {
    if (!page) return;
    const run = nextRead(task, entries, page, wait);
    setEntries(run);
    const next = progress(task, run);
    if (!next.blocked && !next.finished) setOffset(String(next.missing[0]));
  }

  return <section aria-label="Practice run" className={panel}>
    <h2 className="text-xl font-bold">Collect {task.rows.length} games in {task.budget} calls</h2>
    <p>Request up to 10 rows at once, ordered by game ID. Offset counts how many matching rows to skip.
      The lab allows two reads per simulated minute. These limits apply only here.</p>
    <div className="flex flex-wrap gap-x-5 gap-y-1 border-y py-3 font-semibold tabular-nums">
      <span>{seen.size} of {task.rows.length} games</span>
      <span>Calls left · {left}</span>
      <span>Repeated rows · {state.repeats}</span>
    </div>
    <div role="status" className="font-medium">
      {last?.status === 429 ? <p>429 · Two reads in this minute. Advance one minute to retry offset {last.offset} with limit {last.limit}.
        This rejection cost no practice calls.</p>
        : last && <p>200 · Offset {last.offset} returned {last.ids.length} rows, {last.added} new.</p>}
      {complete ? <p>Challenge complete. Every game is present. {state.repeats === 0 && "No repeats."}</p>
        : finished ? <p>Out of calls with {missing.length} games missing. Try again with a larger page or fewer overlaps.</p>
        : !blocked && <p>Next missing offset · {missing[0]}. {state.inWindow === 2
          ? "Advance a minute before reading again, or try a request to see the rate limit."
          : "Read this page or choose your own offset."}</p>}
    </div>

    {!finished && <form className="space-y-3" onSubmit={e => { e.preventDefault(); read(blocked); }}>
      <fieldset disabled={blocked} className="grid min-w-0 max-w-sm grid-cols-2 gap-3">
        <label className="grid min-w-0 gap-1">Offset
          <input className={input} inputMode="numeric" value={offset} onChange={e => setOffset(e.target.value)} />
        </label>
        <label className="grid min-w-0 gap-1">Limit
          <input className={input} inputMode="numeric" value={limit} onChange={e => setLimit(e.target.value)} />
        </label>
      </fieldset>
      {!page && <p role="alert">Use whole numbers. Offset runs from 0 to {task.rows.length - 1} and limit from 1 to 10.</p>}
      {!blocked && <>
        {estimate !== null && <p>At this limit, starting each page at the first missing row takes {estimate} more
          {estimate === 1 ? " call" : " calls"}. {estimate > left && "That exceeds your budget."}</p>}
        {page && page.offset !== missing[0] && <p>Custom offset. This read would add{" "}
          {task.rows.slice(page.offset, page.offset + page.limit).filter(row => !seen.has(row.id)).length} new games.</p>}
      </>}
      <div className={actions}>
        <button type="submit" className={primary} disabled={!page}>{blocked ? "Advance and retry" : "Read page"}</button>
        {!blocked && <>
          {state.inWindow === 2 && <button type="button" className={button} disabled={!page}
            onClick={() => read(true)}>Advance and read</button>}
          {suggested && <button type="button" className={button} onClick={() => {
            setOffset(String(missing[0])); setLimit(String(suggested));
          }}>Fit budget · {suggested} rows</button>}
        </>}
      </div>
      {!blocked && !suggested && <p>Even 10 rows per call cannot finish this run. Restart to try a new plan.</p>}
    </form>}

    {!finished && !blocked && <details>
      <summary className="cursor-pointer py-3 font-semibold">Jump to a missing offset ({missing.length})</summary>
      <div className={actions}>{missing.map(i => <button key={i} type="button" className={button}
        aria-label={"Use offset " + i} onClick={() => setOffset(String(i))}>{i}</button>)}</div>
    </details>}

    {!!entries.length && !finished && <details>
      <summary className="cursor-pointer py-3 font-semibold">Preview recovery</summary>
      <p>Replay any pending retry, then request ten rows from each first gap. This preview spends no calls.</p>
      <ol className="divide-y">{plan.steps.map((s, i) => <li className="py-2" key={i}>
        {i + 1}. {s.action} · Minute {s.minute} · Offset {s.offset} · Limit {s.limit}
        <p>New {s.added} · Repeated {s.repeats} · Missing {s.missing} · Calls left {s.calls_left}</p>
      </li>)}</ol>
      <p>{plan.remaining.length ? "Still missing offsets " + plan.remaining.join(", ") :
        "All games recovered. Spare calls " + plan.spare + "."}</p>
      <div className={actions}>
        <button className={button} onClick={() => {
          const step = plan.steps[0];
          setEntries(nextRead(task, entries, step, step.action !== "Read"));
          setLimit("10");
          setOffset(String(plan.steps[1]?.offset ?? 0));
        }}>Take first recovery step</button>
        <a className={button} download="practice-recovery.csv"
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv(plan.steps))}>Save recovery (CSV)</a>
      </div>
    </details>}

    {!!entries.length && <>
      <div className={actions}>
        <button className={button} onClick={() => {
          setEntries([]); setOffset("0"); setLimit("6");
        }}>Restart run</button>
        <a download="sdv-practice-log.json" className={button}
          href={"data:application/json;charset=utf-8," + encodeURIComponent(practiceLog(task, entries))}>Save log (JSON)</a>
        {complete && <a download="sdv-fictional-games.csv" className={button}
          href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv(collected.map(g => ({
            ...g, source: "Synthetic practice games",
          }))))}>Save games (CSV)</a>}
      </div>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">Request history</summary>
        <ol className="divide-y">
          {entries.map((e, i) => <li key={i} className="py-2">
            {i + 1}. Minute {e.window} · {e.status} · Offset {e.offset} · Limit {e.limit}
            {e.status === 200 && <button className={button} onClick={() => {
              setEntries(entries.slice(0, i));
              setOffset(String(e.offset)); setLimit(String(e.limit));
            }}>Rewind before request {i + 1}</button>}
            <p>{e.status === 429 ? "Rate limited" : "Game IDs " + e.ids.join(", ") + " · " + e.added + " new"}</p>
          </li>)}
        </ol>
      </details>
      <h3 className="font-semibold">Collected games · {seen.size} unique</h3>
      <TutorialTable key={entries.length} label="Collected fictional games" rows={collected} stack />
    </>}
  </section>;
}
