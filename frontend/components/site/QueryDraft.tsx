"use client";

import { useId } from "react";
import { Button } from "@components/ui/button";
import { differences } from "@lib/savedQueries";
import { evidenceLimit } from "@lib/workspaceEvidence";
import type { DraftField, planQuery } from "@lib/queryPlan";
import type { Query } from "@lib/workspaceQuery";

type Props = {
  draft: Query;
  previous?: Query;
  plan: ReturnType<typeof planQuery>;
  busy: boolean;
  evidence: boolean;
  needsPreview: boolean;
  patch: (fields: Partial<Query>) => void;
  restore: (source: "original" | "previous") => void;
};

const field = "min-h-11 w-full min-w-0 rounded-md border bg-background px-3 py-2 text-base disabled:opacity-60";

export default function QueryDraft({ draft, previous, plan, busy, evidence, needsPreview, patch, restore }: Props) {
  const prefix = useId();
  const changes = previous && plan.query ? differences(previous, plan.query) : [];
  const issue = (name: DraftField) => {
    const message = plan.issues[name];
    return message && <span className="mt-1 block text-sm font-medium" id={prefix + name}>{message}</span>;
  };
  const props = (name: DraftField) => ({
    id: prefix + "-" + name, className: field, "aria-invalid": !!plan.issues[name],
    "aria-describedby": plan.issues[name] ? prefix + name : undefined,
  });

  return <>
    <fieldset disabled={busy} className="grid min-w-0 gap-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
      <legend className="sr-only">Query settings</legend>
      <div>
        <label htmlFor={prefix + "-column"}>Filter column</label>
        <input {...props("column")} placeholder="season" value={draft.column} onChange={e => patch({ column: e.target.value })}/>
        {issue("column")}
      </div>
      <label>Condition
        <select className={field} disabled={!draft.column} value={draft.operator} onChange={e => patch({ operator: e.target.value as Query["operator"] })}>
          {Object.entries({eq:"Equals",ne:"Excludes",gte:"At least",lte:"At most",gt:"Above",lt:"Below"}).map(([key,label]) =>
            <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <div>
        <label htmlFor={prefix + "-value"}>Value</label>
        <input {...props("value")} placeholder="2025" value={draft.value} onChange={e => patch({value:e.target.value})}/>
        {issue("value")}
      </div>
      <div>
        <label htmlFor={prefix + "-order"}>Order by</label>
        <input {...props("order")} placeholder="game_id" value={draft.order} onChange={e => patch({order:e.target.value})}/>
        {issue("order")}
      </div>
      <label>Direction
        <select className={field} disabled={!draft.order} value={draft.descending ? "desc":"asc"} onChange={e => patch({ descending:e.target.value === "desc" })}>
          <option value="asc">Ascending</option><option value="desc">Descending</option>
        </select>
      </label>
      <div>
        <label htmlFor={prefix + "-limit"}>Rows</label>
        <input {...props("limit")} type="number" min="1" max={evidence ? evidenceLimit : 250} value={draft.limit || ""} onChange={e => patch({limit:Number(e.target.value)})}/>
        {issue("limit")}
      </div>
    </fieldset>
    <div className="space-y-1 rounded-md bg-muted p-3 text-sm">
      <p role="status">{needsPreview ? "Preview a question before approving this request." :
        plan.request ? <>Planned request · <code className="break-all">{plan.request}</code></> :
        Object.keys(plan.issues).length ? "Correct the fields above to preview this request." : "Browse datasets again to select a valid table."}</p>
      {(!draft.column || !draft.order) && <p className="text-muted-foreground">
        {!draft.column && "Condition is inactive without a filter column. "}
        {!draft.order && "Direction is inactive without an order column."}
      </p>}
      {changes.length > 0 && <details>
        <summary className="cursor-pointer py-3 font-semibold">Changes since last run · {changes.length}</summary>
        {changes.map(({ key, left, right }) =>
          <p className="[overflow-wrap:anywhere]" key={key}><strong>{key}</strong> · {left} → {right}</p>)}
      </details>}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button className="min-h-11" variant="outline" disabled={busy} onClick={() => restore("original")}>Restore original</Button>
      {previous && <Button className="min-h-11" variant="outline" disabled={busy} onClick={() => restore("previous")}>Restore last run</Button>}
    </div>
  </>;
}
