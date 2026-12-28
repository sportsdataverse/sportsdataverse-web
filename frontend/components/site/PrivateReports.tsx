"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import NewsletterBlock from "./NewsletterBlock";
import { Button } from "@components/ui/button";
import { reportLink, type Comparison, type Notices, type Schedule } from "@lib/privateReports";
import type { Saved } from "@lib/projects";
import { changeProjects } from "./SavedProjects";

async function call(body: object) {
  const r = await fetch("/api/account/report", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store",
  });
  if (!r.ok) throw Error(r.status === 401 ? "Sign in again." :
    r.status === 403 ? "Check your plan and verified email address." :
    r.status === 404 ? "Report unavailable. Check the account, schedule and link expiration." :
    "Could not confirm the change. Refresh the schedule list before retrying.");
  return r;
}

const field = "min-h-11 min-w-0 max-w-full rounded-md border bg-background p-2 text-base";
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const local = (iso: string) => new Date(iso).toLocaleString();
type Status = { jobs: Schedule[] | null; mail: Notices; saved: Saved[] };

function TeamReport({ id, busy }: { id: string; busy: boolean }) {
  const [data, setData] = useState<Comparison>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function load() {
    setLoading(true); setData(undefined); setError("");
    try {
      const r = await call({ action: "comparison", id });
      setData(await r.json());
    } catch (err) { setError((err as Error).message); }
    finally { setLoading(false); }
  }
  return <div className="space-y-2 rounded-md border p-3">
    <Button disabled={busy || loading} variant="outline" onClick={load}>View team comparison</Button>
    <p role="status">{loading ? "Loading comparison…" : error || (data?.stale ?
      "The refresh is pending or failed. Any results shown are from the last successful run." : "")}</p>
    {data?.report && <div className="space-y-1">
      <p>Source date · {data.report.source_date}</p>
      {Object.entries(data.report.points).map(([team, points]) => {
        const delta = data.report?.change[team];
        return <p className="break-words" key={team}>Team {team} · {points} points · {delta == null ?
          "No prior result" : "Change " + (delta > 0 ? "+" : "") + delta}</p>;
      })}
      <button className="min-h-11 cursor-pointer underline" onClick={() => {
        const summary = document.getElementById("query-" + id);
        summary?.closest("details")?.setAttribute("open", "");
        summary?.focus();
      }}>View saved query</button>
    </div>}
  </div>;
}

export default function PrivateReports({ newsletter = false }: { newsletter?: boolean }) {
  const link = useRef<ReturnType<typeof reportLink>>(null);
  const [message, report] = useState("");
  const [busy, wait] = useState(false);
  const [state, set] = useState<Status>();
  const [hasLink, show] = useState(false);
  useEffect(() => {
    function takeLink() {
      if (!location.hash) return;
      link.current = reportLink(location.hash);
      history.replaceState(history.state, "", location.pathname);
      show(!!link.current);
      if (!link.current) report("Incomplete link. Open the original email again.");
    }
    takeLink();
    window.addEventListener("hashchange", takeLink);
    return () => window.removeEventListener("hashchange", takeLink);
  }, []);

  async function act(body?: {action: string; id: string; [name: string]: unknown}) {
    wait(true); report("");
    try {
      if (body) await call(body);
      const [status, saved] = await Promise.all([call({ action: "list" }), changeProjects({action:"list"})]);
      set({ ...await status.json(), saved: saved.items });
      if (body) report(body.action === "disable" ? "Report email stopped. Previous links are no longer valid." :
        body.action === "enable" ? "Email enabled for future runs." : "Schedule updated.");
    } catch (err) { set(undefined); report((err as Error).message); }
    finally { wait(false); }
  }
  async function download() {
    if (!link.current) return;
    wait(true); report("");
    try {
      const result = await call(link.current);
      const url = URL.createObjectURL(await result.blob());
      const anchor = document.createElement("a");
      anchor.download = "sdv-report.json"; anchor.href = url; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      report("Download started.");
    } catch (err) { report((err as Error).message); }
    finally { wait(false); }
  }
  return <div className="space-y-4 text-base [&_button]:min-h-11 [&_button]:max-w-full [&_button]:h-auto [&_button]:whitespace-normal">
    {hasLink && <div className="space-y-3 rounded-lg border p-4">
      <h2 className="text-lg font-semibold">Your report</h2>
      <p>The link expires one hour after the run. Only the original account can download it.</p>
      <Button disabled={busy} onClick={download}>Download JSON report</Button>
    </div>}
    <p>Each successful scheduled query uses one monthly call. Email is optional and contains a private link. Pausing clears the result and keeps your email preference for when you resume. You can stop email separately.</p>
    <Button disabled={busy} variant="outline" onClick={() => act()}>{state ? "Refresh schedules" : "Load saved queries and schedules"}</Button>
    <p role="status">{busy ? "Working…" : message}</p>
    {state?.jobs === null && <p>Scheduling is unavailable. You can still stop report email.</p>}
    {state && !state.saved.length && <p>Save a query in your workspace to schedule a report.</p>}
    {state && state.saved.map(q => {
      const job = state.jobs?.find(j => j.query_id === q.id);
      const weekly = job?.status.startsWith("weekly_");
      const mail = state.mail.items.find(j => j.query_id === q.id);
      return <section key={q.id} className="space-y-3 rounded-lg border p-4">
        <h2 className="break-all text-lg font-semibold">{q.project} · {q.name}</h2>
        <details>
          <summary id={"query-" + q.id} className="min-h-11 cursor-pointer break-all">{q.query.league}.{q.query.table} · Up to {q.query.limit} rows</summary>
          <p className="break-all">{q.query.column ? [q.query.column, q.query.operator, q.query.value].join(" ") : "No filter"} · {q.query.order ? q.query.order + (q.query.descending ? " descending" : " ascending") : "Default order"}</p>
        </details>
        {job?.status.endsWith("_expired") && !job.next_action && <p>Refresh schedules to check whether this report can resume.</p>}
        {job?.next_action === "check_plan" && <p>This schedule paused when access ended. <Link className="underline" href="/account">Check billing and plan access</Link> before resuming.</p>}
        {job?.next_action === "review_query_or_access" && <p>Check the saved query and account permissions before resuming.</p>}
        {job?.next_action === "resume" && <div className="space-y-2"><p>Access restored. Resume only the schedules you want. Missed runs stay skipped.</p>
          <Button disabled={busy} onClick={() => act({action:"resume",id:q.id})}>Resume at next scheduled time</Button></div>}
        {weekly && job?.next_at && <TeamReport key={job.status + job.last_at} id={q.id} busy={busy}/>}
        {job?.status === "weekly_failed" && <Button disabled={busy} onClick={() => act({ action:"retry",id:q.id })}>Retry this week’s report</Button>}
        {job && <p>Status · {job.status.replaceAll("_", " ")}{job.last_at && " · Last run " + local(job.last_at)}{job.next_at && " · Next run " + local(job.next_at)} (your local time)</p>}
        {state.jobs && !job?.status.endsWith("_expired") && <form key={job?.next_at ?? "off"} className="flex flex-wrap items-end gap-3" onSubmit={e => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const compare = f.has("compare");
          if (compare && !f.get("weekday")) { report("Choose a weekday for team comparisons."); return; }
          void act({action:compare ? "weekly" : "save",id:q.id,zone:f.get("zone"),hour:Number(f.get("hour")),
            weekday:f.get("weekday") === "" ? null : Number(f.get("weekday"))});
        }}>
          <label className="flex min-h-11 w-full cursor-pointer items-start gap-2">
            <input type="checkbox" name="compare" defaultChecked={weekly} className="mt-1 size-5 shrink-0"/>
            <span className="min-w-0"><strong>Private weekly comparison</strong><br />
              Choose a weekday. Return two rows with distinct <code>team_id</code> values, whole-number <code>points</code> and the same <code>as_of</code> date. No email or channel delivery.
            </span>
          </label>
          <label className="grid gap-1">Frequency<select className={field} name="weekday" defaultValue={job?.weekday ?? ""}>
            <option value="">Daily</option>{days.map((d,i)=><option key={d} value={i}>{d}</option>)}
          </select></label>
          <label className="grid gap-1">Hour (0–23)<input className={field} name="hour" type="number" required min="0" max="23" defaultValue={job?.hour ?? 8}/></label>
          <label className="grid min-w-0 gap-1">Time zone<input className={field} name="zone" required maxLength={80} defaultValue={job?.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone}/></label>
          <Button disabled={busy}>{job?.next_at ? "Replace schedule" : "Start schedule"}</Button>
          {job?.next_at && <Button type="button" disabled={busy} variant="outline" onClick={() => act({action:"pause",id:q.id})}>Pause</Button>}
        </form>}
        {newsletter && job && !weekly && <NewsletterBlock id={q.id} revision={job.status + "/" + job.last_at} disabled={busy}
          preview={async input => (await call(input)).json()} />}
        {mail && <p>Email · {mail.state} · {mail.attempts} attempts{mail.attempted_at && " · " + local(mail.attempted_at)}</p>}
        {mail ? <Button variant="outline" disabled={busy} onClick={() => act({action:"disable",id:q.id})}>Stop report email</Button> :
          !weekly && job?.next_at && state.mail.available && <Button variant="outline" disabled={busy} onClick={() => act({action:"enable",id:q.id})}>Email future links to my verified address</Button>}
      </section>;
    })}
  </div>;
}
