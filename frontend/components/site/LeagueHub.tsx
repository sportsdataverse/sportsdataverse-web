"use client";
import { useState } from "react";
import { combine, snapshot, leagueId, type Snapshot } from "@lib/leagueHub";
import type { League } from "@lib/leagueImport";
import { Button } from "@components/ui/button";
import ResultTable from "./ResultTable";

type Props = {
  scope: string;
  current: League | null;
  onSwitch: (l: League | null) => void;
};

function Entry({
  current,
  prior,
  save,
}: {
  current: League;
  prior?: Snapshot;
  save: (raw: string) => void;
}) {
  const [json, edit] = useState(
    JSON.stringify(
      prior
        ? { label: prior.label, pending: prior.pending, lines: prior.lines }
        : {
            label: current.id,
            pending: [],
            lines: current.roster.slice(0, 1).map((p) => ({
              player: p.player,
              position: "ALL",
              stats: current.scoring.map((r) => ({
                stat: r.stat,
                value: null,
              })),
            })),
          },
      null,
      2,
    ),
  );
  return (
    <div className="space-y-2">
      <label>
        Scoring label, pending player IDs and projected stats for {current.id}
        <textarea
          aria-label="League projections JSON"
          rows={5}
          className="w-full rounded border bg-background p-2 font-mono text-sm"
          maxLength={90000}
          value={json}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <Button onClick={() => save(json)}>
        Connect or refresh {current.id}
      </Button>
    </div>
  );
}
export default function LeagueHub({ scope, current, onSwitch }: Props) {
  const [items, set] = useState<Snapshot[]>([]);
  const [busy, wait] = useState(false);
  const [message, report] = useState("");
  const storage = "league-hub-" + scope;
  function saved() {
    const pairs = JSON.parse(sessionStorage.getItem(storage) ?? "[]");
    if (
      !Array.isArray(pairs) ||
      pairs.length > 8 ||
      pairs.some(
        (p) =>
          !Array.isArray(p) ||
          p.length !== 2 ||
          p.some((x: unknown) => typeof x !== "string"),
      )
    )
      throw Error();
    return new Map<string, string>(pairs);
  }
  async function exchange(input: unknown) {
    const res = await fetch("/api/account/leagues", {
      method: "POST",
      headers: { "content-type": "application/json", "x-workspace": scope },
      body: JSON.stringify({ snapshot: input }),
    });
    if (!res.ok) throw Error();
    return res.json();
  }
  async function open() {
    wait(true);
    report("");
    set([]);
    try {
      const loaded: Snapshot[] = [];
      let expired = 0;
      for (const [id, token] of saved()) {
        try {
          const s = snapshot((await exchange(token)).snapshot);
          if (leagueId(s.league) !== id) throw Error();
          loaded.push(s);
        } catch {
          expired++;
        }
      }
      set(loaded);
      report(
        expired
          ? expired +
              " unavailable. Check access, refresh the import or clear saved connections."
          : loaded.length + " leagues loaded.",
      );
    } catch {
      report("Unable to open these snapshots.");
    } finally {
      wait(false);
    }
  }
  async function save(raw: string) {
    if (!current) return;
    wait(true);
    try {
      const s = snapshot({
        ...JSON.parse(raw),
        league: current,
        refreshed: new Date().toISOString(),
      });
      const id = leagueId(current),
        tokens = saved();
      if (tokens.size >= 8 && !tokens.has(id)) throw Error();
      const { token } = await exchange(s);
      if (typeof token !== "string" || token.length > 249900) throw Error();
      tokens.set(id, token);
      sessionStorage.setItem(storage, JSON.stringify([...tokens]));
      set([...items.filter((v) => leagueId(v.league) !== id), s]);
      report(
        "Saved " +
          id +
          ". Open all connections to include earlier sessions in this tab.",
      );
    } catch {
      report(
        "Check permissions, projections, unique player IDs and the eight-league limit. Existing connections are unchanged.",
      );
    } finally {
      wait(false);
    }
  }
  function disconnect(id?: string) {
    try {
      if (!id) sessionStorage.removeItem(storage);
      else {
        const t = saved();
        t.delete(id);
        sessionStorage.setItem(storage, JSON.stringify([...t]));
      }
      set(id ? items.filter((s) => leagueId(s.league) !== id) : []);
      onSwitch(null);
      report("Removed from connected leagues.");
    } catch {
      report("Unable to remove the saved connection.");
    }
  }
  return (
    <details className="min-w-0 rounded-md border p-4">
      <summary className="cursor-pointer font-semibold">
        Connected leagues
      </summary>
      <fieldset className="mt-3 min-w-0 space-y-3" disabled={busy}>
        <p>
          Connect up to eight approved imports. Reuse consistent player IDs
          within each sport. The same sport and league ID replaces its snapshot.
          Encrypted connections last up to 24 hours in this tab, separate from
          the primary league and saved drafts.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={open}>
            Open all connections
          </Button>
          <Button variant="outline" onClick={() => disconnect()}>
            Clear connections
          </Button>
        </div>
        {current ? (
          <Entry
            key={leagueId(current)}
            current={current}
            prior={items.find((s) => s.league === current)}
            save={save}
          />
        ) : (
          <p>Import a league and confirm permission below to connect it.</p>
        )}
        <p role="status">{message}</p>
        {items.map((s) => {
          const id = leagueId(s.league);
          return (
            <section
              className="space-y-2 break-all rounded border p-3"
              key={id}
            >
              <h4>
                {id} · {s.label}
              </h4>
              <p>
                {s.pending.length} pending · Refreshed {s.refreshed} · Manual
                snapshot
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => onSwitch(s.league)}>Use {id}</Button>
                <Button variant="outline" onClick={() => disconnect(id)}>
                  Disconnect {id}
                </Button>
              </div>
            </section>
          );
        })}
        {items.length > 0 && (
          <>
            <h4>Roster overlap and lineup decisions</h4>
            <p>
              League counts include the current roster. A blank projection means
              a missing input. Each league uses its own scoring rules.
            </p>
            <ResultTable rows={combine(items)} />
          </>
        )}
      </fieldset>
    </details>
  );
}
