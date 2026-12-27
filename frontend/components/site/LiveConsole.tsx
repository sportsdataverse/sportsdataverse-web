"use client";

import { useEffect, useRef, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { Button } from "@components/ui/button";
import { frame, timeline, type Play } from "@lib/liveTimeline";
import { replayName, type ReplayId } from "@lib/replayGames";

const spec = defineTable<Play>().columns(c => [
  c.int("order", { label: "Play" }), c.text("clock", { label: "Game clock" }),
  c.text("text", { label: "Event" }), c.int("revision", { label: "Revision" }),
]).build();
const field = "rounded-md border bg-background px-3 py-2 text-sm";

export default function LiveConsole({ leagues, cap, replay }: { leagues: readonly string[]; cap: number; replay?: ReplayId }) {
  const source = useRef<EventSource | null>(null);
  const [state, setState] = useState("Ready");
  const [session, setSession] = useState("");
  const [plays, setPlays] = useState<Play[]>([]);
  const [updated, setUpdated] = useState<number | null>(null);
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (state !== "Connected" || !replay) return;
    const timer = setTimeout(() => setStale(true), 5000);
    return () => clearTimeout(timer);
  }, [updated, state, replay]);
  const [streams, setStreams] = useState("—");
  const [reconnects, setReconnects] = useState(0);

  function stop(message: string) {
    source.current?.close();
    source.current = null;
    setState(message);
  }
  useEffect(() => {
    function leave() { if (source.current) stop("Disconnected"); }
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      source.current?.close();
      source.current = null;
    };
  }, []);

  const running = ["Connecting", "Connected", "Reconnecting"].includes(state);
  function start(game?: { league: string; game: string }) {
    if (source.current) return;
    const params = game ? new URLSearchParams({ mode: "feed", ...game }) : replay ? "mode=demo&replay=" + replay : "mode=demo";
    const client = new EventSource("/api/account/live?" + params);
    source.current = client;
    setSession(game ? game.league.toUpperCase() + " · " + game.game : "Fictional replay");
    setPlays([]);
    setUpdated(null);
    setStale(false);
    setStreams("—");
    setReconnects(0);
    setState("Connecting");
    client.onerror = () => {
      if (source.current !== client) return;
      if (client.readyState === EventSource.CLOSED) return stop("Connection failed. Check access and try again.");
      setState("Reconnecting");
      setReconnects(n => n + 1);
    };
    client.onmessage = event => {
      if (source.current !== client) return;
      try {
        const data = JSON.parse(event.data);
        switch (data.type) {
          case "connected":
            setState("Connected");
            setStale(false);
            setStreams(data.count + " of " + data.cap);
            break;
          case "update": {
            const update = frame.parse(data.frame);
            setPlays(prev => timeline(prev, update));
            setUpdated(Date.now());
            setStale(false);
            break;
          }
          case "complete": stop("Complete"); break;
          case "limit": stop("Stream limit reached. Disconnect another stream and try again."); break;
          default: stop("Stream unavailable. Try again later.");
        }
      } catch {
        stop("Invalid stream data. Reconnect to try again.");
      }
    };
  }

  return <section className={replay ? "min-w-0 space-y-3 rounded-lg border p-4" : "min-w-0 space-y-5"}
    aria-label={replay ? replayName(replay) : "Live feed"}>
    {replay && <h2 className="font-display text-xl font-semibold uppercase">{replayName(replay)}</h2>}
    {leagues.length ? <form className="flex flex-wrap items-end gap-3 text-sm" onSubmit={e => {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      start({ league: String(fields.get("league")), game: String(fields.get("game")) });
    }}>
      <label className="grid gap-1">League
        <select className={field} name="league" disabled={running}>
          {leagues.map(name => <option key={name} value={name}>{name.toUpperCase()}</option>)}
        </select>
      </label>
      <label className="grid gap-1">Game ID
        <input className={field} required pattern="[0-9]{1,12}" inputMode="numeric" name="game" disabled={running} />
      </label>
      <Button type="submit" disabled={running}>Connect</Button>
    </form> : !replay && <p>Live game connections are unavailable. You can test the console with a fictional replay.</p>}
    <div className="space-y-3 rounded-lg border p-4">
      {!replay && <p className="text-sm">The replay disconnects after two plays, repeats the second play and corrects the first basket.
        Each connection uses one of your {cap} workspace streams.</p>}
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => start()} disabled={running}>Start replay</Button>
        <Button variant="outline" onClick={() => stop("Disconnected")} disabled={!running}>Disconnect</Button>
      </div>
    </div>
    <div className="space-y-2">
      {replay ? <p className="font-mono text-lg">{plays.at(-1)?.clock ?? "—"}</p> :
        <h2 className="font-display text-xl font-semibold uppercase">{session || "Play timeline"}</h2>}
      <p role="status"><span aria-hidden className="mr-2 inline-block size-2 bg-primary" />
        {stale && state === "Connected" ? "Stalled · no update in 5 seconds" : state}</p>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        {[["Last update", updated ? new Date(updated).toLocaleTimeString() : "—"], ["Reconnect attempts", reconnects], ["Streams at last connection", streams]].map(([label, value]) =>
          <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
      </dl>
    </div>
    <p className="text-sm text-muted-foreground">Latest 300 plays in game order. Corrections increase the revision number.</p>
    <DataTable label="Play timeline" spec={spec} rows={plays} empty="Waiting for the first play." />
  </section>;
}
