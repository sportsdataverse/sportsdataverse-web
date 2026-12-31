"use client";

import { useState } from "react";
import { members, seats, reports, access, type Seat, type LinkState } from "@lib/sharePractice";
import { panel, control } from "./PublicDataPage";

export default function SharePractice() {
  const [index, select] = useState(1);
  const [person, choose] = useState<Seat>("Max");
  const [link, setLink] = useState<LinkState>("view");
  const report = reports[index];
  const rights = access(person, report, link);
  return <section className={panel} aria-labelledby="share-practice">
    <h2 className="text-xl font-semibold" id="share-practice">Preview a view-only link</h2>
    <label className="block">North project
      <select className={control} value={index} onChange={e => select(Number(e.target.value))}>
        {reports.map((r, i) => <option key={r.name} value={i}>{r.name}</option>)}
      </select>
    </label>
    <p>Before sharing, {members.filter(p => access(p, report, "none").read).join(" and ")} can open this report.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Preview as
        <select className={control} value={person} onChange={e => choose(e.target.value as Seat)}>
          {members.map(p => <option key={p} value={p}>{p} · {seats[p].club} {seats[p].role}</option>)}
        </select>
      </label>
      <label>Test link
        <select className={control} value={link} onChange={e => setLink(e.target.value as LinkState)}>
          <option value="none">Before sharing</option><option value="view">Active · view only</option>
          <option value="expired">Expired</option>
        </select>
      </label>
    </div>
    <div role="status" className="space-y-2 border-l-4 border-primary pl-3">
      <strong>{person} {rights.read ? "can" : "cannot"} open {report.name} · {rights.reason}</strong>
      <p>{[
        rights.read && "View report", rights.edit && "Edit report", rights.download && "Download " + report.source,
        rights.transfer && "Transfer", rights.delete && "Delete",
      ].filter(Boolean).join(" · ") || "No actions available"}</p>
      <p>Hidden fields · {rights.hidden.join(", ") || "None"}</p>
    </div>
    <p className="text-sm">Existing roles and shares survive link expiry. Downloading requires separate source access. Only the North owner can transfer or delete a project.</p>
  </section>;
}
