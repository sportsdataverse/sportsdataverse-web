"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import SavedProjects from "./SavedProjects";
import WorkspaceQuery from "./WorkspaceQuery";
import { initialQuery, type Query } from "@lib/workspaceQuery";
import type { EvidenceAccess } from "@lib/workspaceEvidence";
import { leagues } from "@lib/workspace";
import { Button } from "@components/ui/button";

const field = "rounded-md border bg-background px-3 py-2 text-sm";
type Props = { bulk: boolean; chartStudio: boolean; evidence: EvidenceAccess };
export default function Workspace(props: Props) {
  // A sign-out or account change in another tab must also clear drafts and loaded rows.
  const { data, status } = useSession();
  if (status === "loading") return <p role="status">Checking your session…</p>;
  if (status === "unauthenticated") return <p role="alert">Sign in again to use the workspace.</p>;
  return <WorkspaceTools key={data?.owner} {...props}/>;
}

function WorkspaceTools({ bulk, chartStudio, evidence }: Props) {
  const [league, setLeague] = useState<Query["league"]>("nba");
  const [tables, setTables] = useState<string[]>([]);
  const [table, setTable] = useState("");
  const [library, refresh] = useState(0);
  const [restored, restore] = useState<Query | null>(null);
  const [revision, bump] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function load() {
    setPending(true);
    setMessage("");
    restore(null);
    setTable("");
    setTables([]);
    try {
      const response = await fetch("/api/account/workspace", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "catalog", league }),
      });
      const data = await response.json();
      if (!response.ok) return setMessage(data.message);
      setTables(data.tables);
      setMessage(data.tables.length ? `${data.tables.length} datasets available` : "No datasets available for this league.");
    } catch {
      setMessage("Could not load datasets. Please try again.");
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <SavedProjects seasonal={chartStudio} key={library} open={query => {
        if (pending) return;
        setLeague(query.league); setTables([query.table]); setTable(query.table);
        setMessage("Filters loaded. Run the query to recheck access.");
        restore(query); bump(n => n+1);
      }}/>
      <h2 className="font-display text-2xl font-semibold uppercase">Datasets</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">League
          <select value={league} disabled={pending} className={field} onChange={(e) => {
            restore(null); setLeague(e.target.value as Query["league"]); setTable(""); setTables([]); setMessage("");
          }}>
            {leagues.map((l) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
          </select>
        </label>
        <Button disabled={pending} onClick={load}>{pending ? "Loading…" : "Browse datasets · 1 call"}</Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">{message}</p>
      {tables.length > 0 && <label className="grid max-w-lg gap-1 text-sm">Dataset
        <select className={field + " w-full"} value={table} onChange={(e) => {restore(null); setTable(e.target.value);}}>
          <option value="">Select a dataset</option>
          {tables.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>}
      {table && <WorkspaceQuery bulk={bulk} chartStudio={chartStudio} evidence={evidence} key={league + "." + table + revision} onSave={() => refresh(n => n+1)} initial={restored ?? initialQuery(league, table)} />}
    </section>
  );
}
