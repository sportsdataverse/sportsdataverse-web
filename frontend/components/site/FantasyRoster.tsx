"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";

// Only the named hidden field is submitted. Keep missing estimates distinct
// from an explicit zero even when a user clears one of the example values.
const fields = {
  passing: "Pass yards", passTD: "Pass TD", interceptions: "Interceptions",
  scrimmage: "Rush + receiving yards", touchdowns: "Rush + receiving TD", catches: "Catches",
};
type Player = { id: number; name: string; position: string; starter: boolean } &
  Record<keyof typeof fields, number | null>;
const style = "min-w-0 rounded-md border bg-background p-2 text-sm";

export default function FantasyRoster({ initial, onEdit }: { initial: string; onEdit: () => void }) {
  const [players, change] = useState<Player[]>(() => JSON.parse(initial));
  const update = (id: number, patch: Partial<Player>) =>
    change(rows => rows.map(p => p.id === id ? { ...p, ...patch } : p));
  return <div className="w-full min-w-0 space-y-3">
    <input type="hidden" name="dataset" value={JSON.stringify(players)} />
    <p className="text-sm">Enter weekly projections. Leave a number empty for an unavailable projection. Mark starters to set the lineup size at each position.</p>
    {players.map((p, i) => <fieldset key={p.id} className="grid min-w-0 grid-cols-2 gap-3 rounded-md border p-3 text-sm md:grid-cols-5">
      <legend className="px-1">Player {i + 1}</legend>
      <label className="grid gap-1">Name
        <input autoComplete="off" className={style} value={p.name} required maxLength={50} onChange={e => update(p.id, { name: e.target.value })} />
      </label>
      <label className="grid gap-1">Position
        <select className={style} value={p.position} onChange={e => update(p.id, { position: e.target.value })}>
          {["QB", "RB", "WR", "TE"].map(pos => <option key={pos}>{pos}</option>)}
        </select>
      </label>
      {(Object.keys(fields) as (keyof typeof fields)[]).map(stat => <label key={stat} className="grid content-between gap-1">
        {fields[stat]}
        <input type="number" step="any" className={style} value={p[stat] ?? ""}
          onChange={e => update(p.id, { [stat]: e.target.value === "" ? null : e.target.valueAsNumber })} />
      </label>)}
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={p.starter} onChange={e => update(p.id, { starter: e.target.checked })} />Starter
      </label>
      <Button variant="outline" type="button" disabled={players.length === 1} onClick={() => { onEdit(); change(players.filter(a => a.id !== p.id)); }}>Remove</Button>
    </fieldset>)}
    <Button type="button" variant="outline" disabled={players.length >= 36}
      onClick={() => { onEdit(); change([...players, { id: Math.max(...players.map(p => p.id)) + 1, name: "", position: "WR", starter: false,
        passing: 0, passTD: 0, interceptions: 0, scrimmage: null, touchdowns: null, catches: null }]); }}>Add player</Button>
  </div>;
}
