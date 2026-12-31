"use client";

import { useState } from "react";
import { servicePairs, accessFilters, type accessPreview } from "@lib/accessPreview";

type Accounts = ReturnType<typeof accessPreview>;
const control = "min-w-0 max-w-full min-h-11 rounded-md border px-2 bg-background";

function Plan({ account }: { account: Accounts[number] }) {
  const { label, limits, verified } = account;
  const count = (n: number) => n.toLocaleString("en-US");
  return <section className="rounded-lg border p-4">
    <h2 className="font-bold">{label}</h2>
    {limits ? <>
      <p>{verified ? "Catalog" : "Planned limits"} · {limits.priceFrom && "From "}${limits.priceUsd}/month</p>
      <p>{count(limits.monthlyCalls)} calls/month · {count(limits.perMinute)}/minute</p>
      <p>{limits.maxRows === null ? "No listed row cap" : count(limits.maxRows) + " rows/page"} · {limits.streams} live streams</p>
    </> : <p>Open downloads remain available. There is no personal API quota.</p>}
  </section>;
}

export default function AccessPreview({ accounts }: { accounts: Accounts }) {
  const [first, choose] = useState("scale");
  const [other, compare] = useState("team");
  const [filter, setFilter] = useState(accessFilters[0]);
  const id = (row: Accounts[number]) => row.limits?.name ?? row.label;
  const [a, b] = [first, other].map(key => accounts.find(row => id(row) === key)!);
  const rows = servicePairs(a.benefits, b.benefits, filter);
  const picker = (title: string, account: Accounts[number], set: (value: string) => void) =>
    <label className="grid gap-1">{title}
      <select className={control} value={id(account)}
        onChange={e => set(e.target.value)}>
        {accounts.map(row => <option key={row.label} value={id(row)}>{row.label}</option>)}
      </select>
    </label>;
  return <section className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
    <h1 className="text-2xl font-bold">Compare plan access</h1>
    <p>Preview workspace features by plan. Held means included but blocked here.
      Ready still requires an eligible account and quota. This comparison never changes your account.</p>
    <a className="inline-flex min-h-11 items-center underline" href="#personas">Compare modeled visitors and roles</a>
    <p>Scale is a staged plan. Organization roles can change page visibility without changing API privileges.</p>
    <div className="grid gap-3 lg:grid-cols-3">
      {picker("View as", a, choose)}
      {picker("Compare with", b, compare)}
      <label className="grid gap-1">Show
        <select className={control} value={filter} onChange={e => setFilter(e.target.value)}>
          {accessFilters.map(name => <option key={name}>{name}</option>)}
        </select>
      </label>
    </div>
    <div className="grid gap-3 md:grid-cols-2"><Plan account={a}/><Plan account={b}/></div>
    <p role="status">{a.label} · {a.benefits.filter(item => item.state !== "Ready").length} of {a.benefits.length} unavailable.
      {" "}{rows.length ? rows.length + " shown." : "No matching services. Try All services."}</p>
    <div className="flex flex-wrap items-center gap-3">
      <button className={control} onClick={() => { choose(other); compare(first); }}>Swap plans</button>
      <a className="inline-flex min-h-11 items-center underline" href="/platform/admin/visibility">Preview page flags</a>
    </div>
    <ul className="divide-y rounded-lg border">
      {rows.map(row => <li key={row.a.title} className="grid gap-3 p-4 lg:grid-cols-3">
        <h2 className="font-semibold">{row.a.title}</h2>
        {[row.a, row.b].map((item, i) => <div key={i}>
          <p className="text-sm">{i ? b.label : a.label}</p>
          <strong>{item.state}</strong>
          <p className="text-sm">{item.reason}</p>
        </div>)}
      </li>)}
    </ul>
  </section>;
}
