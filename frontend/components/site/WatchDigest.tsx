"use client";

import { useState } from "react";
import { Button } from "@components/ui/button";
import { topics, type Board, type Rule } from "@lib/board";
import type { Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";

type Issue = {day:string;rows:Row[]};

export default function WatchDigest({list,send,change}: {
  list:Board["lists"][number]; send:(body:object)=>Promise<Issue>; change:(rules:Rule[])=>void;
}) {
  const [issue,set] = useState<Issue>();
  const [busy,wait] = useState(false);
  const [message,report] = useState("");
  const rules=list.rules??[];
  return <details open={rules.length>0} className="rounded-md border p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Daily watchlist digest · {rules.length} rules</summary>
    <p className="my-3">Check the last completed UTC day on demand. Choose minimum changes in rating points, role share
      percentage points, depth positions or minutes. Season highs count scoring increases. Save changes with the dashboard.
      Rules never send email or monitor live games.</p>
    <ul className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {topics.map(topic=>{
        const rule=rules.find(r=>r.topic===topic);
        const rest=rules.filter(r=>r.topic!==topic);
        return <li key={topic} className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!rule}
            onChange={()=>change(rule?rest:[...rules,{topic,minimum:1}])}/>{topic}</label>
          {rule && topic!=="Injury" && topic!=="Portal" &&
            <form className="flex gap-2" onSubmit={e=>{
              e.preventDefault();
              change([...rest,{topic,minimum:Number(new FormData(e.currentTarget).get("minimum"))}]);
            }}>
              <input type="number" aria-label={topic+" minimum"} className="w-20 rounded border bg-background p-1"
                name="minimum" defaultValue={rule.minimum} step="0.01" min="0.01" max="10000" required/>
              <button className="underline">Apply</button>
            </form>}
        </li>;
      })}
    </ul>
    <Button type="button" variant="outline" disabled={busy||!rules.length||!list.items.length} onClick={async()=>{
      wait(true);set(undefined);report("");
      try {set(await send({action:"digest",list}));}
      catch(err){report((err as Error).message);}
      finally {wait(false);}
    }}>{busy?"Checking…":"Check yesterday"}</Button>
    <p role="status" className="my-2">{message || (issue ? issue.day+" · "+issue.rows.length+" matching changes" : "")}</p>
    {issue && issue.rows.length>0 && <ResultTable rows={issue.rows}/>}
  </details>;
}
