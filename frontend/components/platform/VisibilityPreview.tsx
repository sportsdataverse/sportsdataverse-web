"use client";

import { useState } from "react";
import { compareVisibility, views, visitors, type visibility } from "@lib/visibilityPreview";

const control = "min-h-11 min-w-0 max-w-full rounded-md border bg-background px-2";
const member = visitors.findIndex(v => v.viewer.isOrgMember);

export default function VisibilityPreview({ decisions }: { decisions: ReturnType<typeof visibility>[] }) {
  const [left, choose] = useState(0);
  const [right, compare] = useState(member);
  const [view, filter] = useState(views[0]);
  const rows = compareVisibility(decisions[left], decisions[right], view);
  const picker = (title: string, index: number, set: (index: number) => void) =>
    <label className="grid min-w-0 gap-1">{title}
      <select className={control} value={index} onChange={e => set(Number(e.target.value))}>
        {visitors.map(({ label }, i) => <option key={label} value={i}>{label}</option>)}
      </select>
    </label>;
  const visible = decisions[left].filter(d => d.visible).length;
  return <section className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
    <h1 className="text-2xl font-bold">Preview flags</h1>
    <p>Compare simulated visitors using this deployment’s page rules. Your session stays unchanged.
      Visible pages do not grant API access. Scale is staged and has no plan token in these flags.</p>
    <div className="grid gap-3 lg:grid-cols-3">
      {picker("View as", left, choose)}
      {picker("Compare with", right, compare)}
      <label className="grid min-w-0 gap-1">Show
        <select className={control} value={view} onChange={e => filter(e.target.value)}>
          {views.map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
    </div>
    <div className="flex flex-wrap gap-2">
      <button className={control} onClick={() => { choose(right); compare(left); }}>Swap visitors</button>
      <button className={control} onClick={() => { choose(0); compare(member); filter(views[0]); }}>Reset preview</button>
    </div>
    <p role="status">{visitors[left].label} · {visible} visible · {decisions[left].length - visible} unavailable.
      {" "}{rows.length ? rows.length + " shown." : "No matching items. Try All items."}</p>
    <p className="text-sm">Visible and unavailable refer to the first visitor. Page links open as your own account.</p>
    <ul className="divide-y rounded-lg border">
      {rows.map(r => <li key={r.label} className="grid gap-3 p-4 lg:grid-cols-3">
        <div><h2 className="font-semibold">{r.label}</h2><code className="text-sm">{r.flag}</code>
          <br/><a href={r.href} className="inline-flex min-h-11 items-center underline">{r.href}</a></div>
        {[r.left, r.right].map(({ visible, reason }, i) => <div key={i}>
          <p className="text-sm">{visitors[i ? right : left].label}</p>
          <strong className={visible ? "text-primary" : ""}>{visible ? "Visible" : "Unavailable"}</strong>
          <p className="text-sm">{reason}</p>
        </div>)}
      </li>)}
    </ul>
  </section>;
}
