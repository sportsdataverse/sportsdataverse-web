"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@components/ui/button";
import type { Saved } from "@lib/projects";
import { queryString } from "@lib/workspaceQuery";
import { lifetime, nextRun, recordRun, recovery, sample, schedule, type ReportRun, type ScheduleState } from "@lib/reportSchedule";
import { reportPreview } from "@lib/reportPreview";
import { changeProjects } from "./SavedProjects";
import ResultTable from "./ResultTable";
import ChangeNotices from "./ChangeNotices";

const field = "block w-full rounded-md border bg-background p-2";
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const localTime = (at: number, timeZone: string) =>
  new Date(at).toLocaleString("en-US", { timeZone, dateStyle: "medium", timeStyle: "short" });

type Download = { url: string; expires: number; format: string };
function Report({ saved }: { saved?: Saved }) {
  const [state, setState] = useState<ScheduleState | null>(null);
  const [issue, setIssue] = useState<"ready" | "quota" | "revoked">("ready");
  const [message, report] = useState("");
  const [pending, wait] = useState(false);
  const [download, setFile] = useState<Download | null>(null);
  const limit = saved?.query.limit ?? sample.length;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!download) return;
    const timer = setTimeout(() => setFile(null), Math.max(0, download.expires - Date.now()));
    return () => { clearTimeout(timer); URL.revokeObjectURL(download.url); };
  }, [download]);

  async function run(kind: ReportRun["run"]) {
    if (!state || pending || (kind === "scheduled" && state.paused)) return;
    const attempt: ReportRun = { at: kind === "scheduled" ? state.next : Date.now(), run: kind, status: issue };
    setFile(null);
    wait(true);
    try {
      if (issue === "ready") {
        const blob = await reportPreview(state.plan.format, limit);
        if (!mounted.current) return;
        setFile({ url: URL.createObjectURL(blob), expires: Date.now() + lifetime, format: state.plan.format });
      }
    } catch { attempt.status = "failed"; }
    finally { wait(false); }
    setState(recordRun(state, attempt));
    report(recovery[attempt.status]);
  }

  return <div className="space-y-4">
    <p className="break-all">{saved ? "Planned request · " + queryString(saved.query) : "Example · 2025 NBA team rebounds"}</p>
    <p>One API call per future query run. The file preview uses public example rows up to the query limit.
      It never executes the saved query or reads your private results.</p>
    <details><summary className="cursor-pointer font-semibold">Preview the sample rows</summary>
      <ResultTable rows={sample.slice(0, limit)} />
    </details>
    <form onChange={() => { setState(null); setFile(null); report(""); }} onSubmit={e => {
      e.preventDefault();
      try {
        const plan = schedule.parse(Object.fromEntries(new FormData(e.currentTarget)));
        setState({ plan, next: nextRun(plan, Date.now()), history: [], paused: false });
        report(""); setFile(null);
      } catch { report("Choose a valid time zone and local delivery time."); }
    }}>
      <fieldset className="grid gap-3 sm:grid-cols-3" disabled={pending}>
        <label>Frequency<select className={field} defaultValue="weekly" name="cadence">
          <option value="daily">Daily</option><option value="weekly">Weekly</option>
        </select></label>
        <label>Weekly day<select className={field} defaultValue={1} name="weekday">
          {weekdays.map((day, i) => <option key={day} value={i}>{day}</option>)}
        </select></label>
        <label>Local time<input className={field} required type="time" name="time" defaultValue="09:00" /></label>
        <label>Time zone<input className={field} required name="zone" defaultValue="America/New_York" list="zones" />
          <datalist id="zones">{["UTC","America/New_York","America/Chicago","America/Los_Angeles","Europe/London","Asia/Tokyo"].map(zone =>
            <option key={zone}>{zone}</option>)}</datalist></label>
        <label>File format<select className={field} name="format"><option value="csv">CSV</option><option value="parquet">Parquet</option></select></label>
        <label>Destination<input className={field} readOnly value="Account email · preview" /></label>
        <Button disabled={Boolean(state)} type="submit">Preview schedule</Button>
      </fieldset>
    </form>
    <p className="text-muted-foreground">Skipped local times are omitted. Repeated times run once. Editing the schedule resets its simulation.</p>
    {state && <>
      <p className="font-semibold">{state.paused ? "Paused" : "Next simulated run · " + localTime(state.next, state.plan.zone) + " " + state.plan.zone}</p>
      <div className="flex flex-wrap items-end gap-3">
        <label>Test condition<select className={field} disabled={pending} value={issue} onChange={e => setIssue(e.target.value as typeof issue)}>
          <option value="ready">Ready</option><option value="revoked">Email revoked</option><option value="quota">Quota exhausted</option>
        </select></label>
        <Button disabled={pending || state.paused} onClick={() => run("scheduled")}>Simulate next run</Button>
        <Button disabled={pending} variant="outline" onClick={() => run("manual")}>Manual rerun</Button>
        <Button disabled={pending} variant="outline" onClick={() => {
          setState({ ...state, paused: !state.paused,
            next: state.paused && state.next <= Date.now() ? nextRun(state.plan, Date.now()) : state.next });
        }}>
          {state.paused ? "Resume" : "Pause"}
        </Button>
      </div>
      {download && <a className="underline" download={"sample." + download.format} href={download.url}
        onClick={e => { if (Date.now() >= download.expires) { e.preventDefault(); setFile(null); } }}>
        Download sample {download.format.toUpperCase()} · expires at {new Date(download.expires).toLocaleTimeString()}
      </a>}
      {state.history.length > 0 && <ResultTable rows={state.history.map(r => ({
        Run: r.run, [state.plan.zone]: localTime(r.at, state.plan.zone), Format: state.plan.format, Status: recovery[r.status],
      }))} />}
    </>}
    <p role="status">{pending ? "Preparing sample…" : message}</p>
  </div>;
}

export default function DeliveryPreview() {
  const [saved, list] = useState<Saved[]>([]);
  const [id, choose] = useState("");
  const selected = saved.find(s => s.id === id);
  const source = selected ? selected.query.league + "." + selected.query.table : "nba.team_season_stats";
  const [message, report] = useState("");
  return <section className="space-y-4 rounded-lg border p-4 text-sm">
    <h2 className="text-xl font-semibold">Scheduled reports</h2>
    <div className="flex flex-wrap items-end gap-3">
      <label>Report source<select className={field} value={id} onChange={e => choose(e.target.value)}>
        <option value="">Public example</option>
        {saved.map(s => <option key={s.id} value={s.id}>{s.project} · {s.name}</option>)}
      </select></label>
      <Button variant="outline" onClick={async () => {
        try {
          const items = (await changeProjects({ action: "list" })).items;
          list(items); choose(""); report(items.length ? "" : "Save a workspace query to use it here.");
        } catch { report("Could not load saved queries. The example remains available."); }
      }}>Load saved queries</Button>
    </div>
    <p role="status">{message}</p>
    <p className="text-muted-foreground">Changing the report source starts a fresh preview for that dataset.</p>
    <Report key={"report-" + id} saved={selected} />
    <ChangeNotices key={"notices-" + source} source={source} />
  </section>;
}
