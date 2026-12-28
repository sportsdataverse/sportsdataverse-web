"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { Button } from "@components/ui/button";
import { BroadcastDelay } from "@lib/broadcastDelay";
import { frame, timeline, type Play } from "@lib/liveTimeline";
import { replayName, type ReplayId } from "@lib/replayGames";

const spec = defineTable<Play>().columns(c => [
  c.int("order", { label: "Play" }), c.text("clock", { label: "Game clock" }),
  c.text("text", { label: "Event" }), c.int("revision", { label: "Revision" }),
]).build();
const field = "rounded-md border bg-background px-3 py-2 text-sm";

export default function LiveConsole({ leagues, cap, replay, delayOwner }: { delayOwner?: string; leagues: readonly string[]; cap: number; replay?: ReplayId }) {
  const source = useRef<EventSource | null>(null);
  const buffer = useRef<BroadcastDelay | null>(null);
  const [delay, setDelay] = useState(0);
  const [paused, setPaused] = useState(false);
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

  const stop = useCallback((message: string) => {
    source.current?.close();
    source.current = null;
    buffer.current?.revoke();
    buffer.current = null;
    setPaused(false);
    if (message !== "Complete" && delayOwner) setPlays([]);
    setState(message);
  }, [delayOwner]);
  useEffect(() => {
    function leave() { if (source.current || buffer.current) stop("Disconnected"); }
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      source.current?.close();
      source.current = null;
      buffer.current?.revoke();
      buffer.current = null;
    };
  }, [delayOwner, stop]);

  useEffect(() => {
    if (!delayOwner) return;
    let checking = false;
    let nextCheck = 0;
    const timer = setInterval(async () => {
      const active = buffer.current;
      if (!active || checking || (!active.due(Date.now()) && Date.now() < nextCheck)) return;
      checking = true;
      try {
        const response = await fetch("/api/account/live/access", {
          method: "POST", body: delayOwner, cache: "no-store", signal: AbortSignal.timeout(5000),
        });
        if (active !== buffer.current) return;
        if (response.status !== 204) return stop("Playback stopped. Check live access.");
        nextCheck = Date.now() + 10000;
        const ready = active.take(Date.now(), true);
        if (ready.length) {
          setPlays(prev => ready.reduce(timeline, prev));
          setUpdated(Date.now());
        }
        if (active.complete && !active.pending) stop("Complete");
      } catch {
        if (active === buffer.current) stop("Playback authorization unavailable.");
      } finally { checking = false; }
    }, 1000);
    return () => clearInterval(timer);
  }, [delayOwner, stop]);

  const running = ["Connecting", "Connected", "Reconnecting", "Finishing playback"].includes(state);
  function start(game?: { league: string; game: string }) {
    if (source.current || buffer.current) return;
    const params = game ? new URLSearchParams({ mode: "feed", ...game }) : replay ? "mode=demo&replay=" + replay : "mode=demo";
    const client = new EventSource("/api/account/live?" + params);
    if (delayOwner && delay) buffer.current = new BroadcastDelay(delay);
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
            if (buffer.current) {
              buffer.current.enqueue(update, Date.now());
              break;
            }
            setPlays(prev => timeline(prev, update));
            setUpdated(Date.now());
            setStale(false);
            break;
          }
          case "complete":
            if (buffer.current?.pending) {
              client.close();
              source.current = null;
              buffer.current.complete = true;
              setState("Finishing playback");
            } else stop("Complete");
            break;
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
    {delayOwner && <div className="flex flex-wrap items-center gap-3 text-sm">
      <label>Broadcast delay <select className={field} disabled={running} value={delay} onChange={e => setDelay(Number(e.target.value))}>
        {[0, 5, 10, 15, 30, 45, 60, 90, 120].map(n => <option key={n} value={n}>{n} seconds</option>)}
      </select></label>
      <Button variant="outline" disabled={!running || delay === 0} aria-pressed={paused} onClick={() => {
        if (!buffer.current) return;
        buffer.current.paused = !paused;
        setPaused(!paused);
      }}>{paused ? "Resume playback" : "Pause playback"}</Button>
      <p>Delay applies to this connection. When a source omits presentation time, playback uses arrival time.</p>
    </div>}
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
