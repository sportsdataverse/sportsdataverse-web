"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@components/ui/button";
import type { ScoutingReport } from "@lib/scoutingReport";
import StaffPlan from "./StaffPlan";
import ResultTable from "./ResultTable";

const templates = {
  "Opponent scout": ["Primary actions", "Defensive matchups", "Counter adjustments"],
  "Self scout": ["Possession trends", "Lineup strengths", "Practice priorities"],
  "Rotation plan": ["Approved units and minutes", "Substitution triggers", "Foul contingency"],
  "Postgame": ["Plan versus final minutes", "Observed outcomes", "Next adjustments"],
};

export default function Scouting({id}: {id: string}) {
  const [report, setReport] = useState<ScoutingReport>();
  const [draft, edit] = useState("");
  const [busy, setBusy] = useState(true);
  const [status, announce] = useState("");
  const send = useCallback((action: string, signal?: AbortSignal, changes?: object) => fetch("/api/account/scouting", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, action, ...changes }), signal, cache: "no-store",
  }), [id]);
  const read = useCallback(async (signal?: AbortSignal) => {
    const response = await send("read", signal);
    if (!response.ok) throw Error();
    return await response.json() as ScoutingReport;
  }, [send]);
  const show = useCallback((data: ScoutingReport) => {
    setReport(data);
    edit(data.note ?? "");
    setBusy(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    read(controller.signal).then(data => {
      if (!controller.signal.aborted) show(data);
    }).catch(() => {
      if (!controller.signal.aborted) { setBusy(false); announce("Report unavailable."); }
    });
    return () => controller.abort();
  }, [read, show]);

  async function preview(action: "plan" | "rotate", change: object) {
    if (busy || !report?.planning || !report.editable) return;
    setBusy(true);
    announce("");
    try {
      const response = await send(action, undefined, {
        revision: report.revision, input: { version: report.planning.version, ...change },
      });
      if (response.status === 422) return announce("Use 40 total minutes and respect each player’s approved capacity.");
      if (!response.ok) throw Error();
      return await response.json();
    } catch {
      setReport(undefined);
      edit("");
      announce("Unable to confirm access. Reload this report.");
    } finally { setBusy(false); }
  }

  async function act(action: "save" | "export") {
    if (!report || busy) return;
    setBusy(true);
    announce("");
    try {
      const res = await send(action, undefined, action === "save" ? { note: draft, revision: report.revision } : {});
      if (res.status === 409) return announce("The report changed. Copy your draft before reloading.");
      if (!res.ok) throw Error();
      if (action === "save") {
        show(await read());
        announce("Notes saved.");
      } else {
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement("a");
        a.href = url;
        a.download = "scouting-report.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setReport(undefined);
      edit("");
      announce("Unable to confirm access. Reload this report.");
    } finally { setBusy(false); }
  }

  if (!report) return <p role="status">{busy ? "Loading opponent report…" : status}</p>;
  return <>
    <header className="space-y-2">
      <p className="text-sm font-medium">{report.league.toUpperCase()} · Season ending {report.season}</p>
      <h1 className="text-3xl font-semibold">{report.opponent}</h1>
    </header>
    <section className="min-w-0 space-y-2">
      <h2 className="text-xl font-semibold">Five-player lineups</h2>
      <p className="text-sm">Season totals through {report.asOf}. Net rating is per 100 possessions.</p>
      {report.rows.length ? <ResultTable rows={report.rows}/> : <p>No shared lineups.</p>}
    </section>
    {report.impact && <section className="min-w-0 space-y-2">
      <h2 className="text-xl font-semibold">Transfer outlook</h2>
      <p className="text-sm">Model {report.impact.version} · {report.impact.asOf} · Change in points per 100 possessions</p>
      <ResultTable rows={report.impact.rows}/>
    </section>}
    {report.planning && <StaffPlan key={report.revision} plan={report.planning} editable={report.editable} disabled={busy}
      calculate={active => preview("plan", { active })} rotate={minutes => preview("rotate", { minutes })} />}
    {report.note !== null && <section className="grid gap-3">
      <label htmlFor="notes" className="text-xl font-semibold">Shared scouting notes</label>
      {report.editable && report.planning && <div className="space-y-2">
        <p className="text-sm">Append a template to the draft. Only authorized report members can read your saved notes.</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(templates).map(([title, headings]) => {
            const next = [draft, title + " · " + report.planning?.version + " · " + report.planning?.asOf, ...headings].filter(Boolean).join("\n\n");
            return <Button key={title} disabled={busy || next.length > 4000} variant="outline"
              onClick={() => edit(next)}>{title}</Button>;
          })}
        </div>
      </div>}
      <textarea className="min-h-36 rounded-lg border bg-background p-3" id="notes" value={draft} maxLength={4000}
        readOnly={!report.editable} disabled={busy} onChange={e => edit(e.target.value)}/>
      {report.editable && <Button className="justify-self-start" disabled={busy || draft === report.note}
        onClick={() => act("save")}>Save notes</Button>}
    </section>}
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" disabled={!report.exportable || busy || (report.note ?? "") !== draft}
        onClick={() => act("export")}>Download report</Button>
      {!report.exportable && <p className="text-sm">Downloads are unavailable for this report.</p>}
      <p role="status">{status}</p>
    </div>
  </>;
}
