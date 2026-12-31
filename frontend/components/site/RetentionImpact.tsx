import { useMemo, useState } from "react";
import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import { csv } from "@lib/workspaceQuery";
import { winner, type Choices, type Report } from "@lib/csvDedupe";
import { impactRows, impactViews, retentionImpact } from "@lib/retentionImpact";
import { csvButton, csvSelect, saveReport, type CsvSheet } from "./CsvPair";

type Column = ReturnType<typeof retentionImpact>["columns"][number];
const spec = defineTable<Column & { name: string }>().columns(c => [
  c.int("column", { label: "#" }), c.text("name", { label: "Field" }), c.int("differing", { label: "Groups" }),
  c.int("recoverable", { label: "Recoverable blanks" }), c.int("competing", { label: "Competing values" }),
  c.int("codesOnly", { label: "Missing only" }), c.int("otherValues", { label: "Values dropped" }),
  c.int("firstGap", { label: "First gap group" }), c.int("firstConflict", { label: "First conflict group" }),
]).build();

export default function RetentionImpact({ sheet, choices, report, marker, blocked, jump }: {
  sheet: CsvSheet; choices: Choices; report: Report; marker: string; blocked: boolean; jump: (id: number) => void;
}) {
  const [view, filter] = useState<typeof impactViews[number]>("All differences");
  const impact = useMemo(() => retentionImpact(sheet.rows, sheet.headers.length, marker,
    report.repeats.map(g => ({ ...g, keep: winner(g, choices) }))), [report, choices, sheet, marker]);
  const rows = impactRows(impact.columns, view);
  const gap = rows.find(c => c.firstGap);
  const conflict = rows.find(c => c.firstConflict);
  return <details className="border-y py-3">
    <summary className="cursor-pointer font-medium">Check what keeping these rows would lose</summary>
    <div className="mt-3 grid min-w-0 gap-3">
      <p role="status">{impact.affectedGroups} groups with recoverable blanks · {impact.columns.length} fields with differences</p>
      <p>Across all groups, a recoverable blank is a missing cell on the kept row with another value available.
        Competing means two or more distinct filled values. Missing only means different missing codes.
        Values dropped counts distinct alternatives per group. Suggestions count until you pick a row.</p>
      <label className="grid min-w-0 gap-1">Field impact
        <select className={csvSelect} value={view} onChange={e => filter(e.target.value as typeof view)}>
          {impactViews.map(v => <option key={v}>{v}</option>)}
        </select>
      </label>
      <DataTable spec={spec} label="Retention impact" rows={rows.map(c => ({ ...c, name: sheet.headers[c.column - 1] }))}
        empty="No fields match this impact."/>
      <div className="flex flex-wrap gap-2">
        {gap && <button className={csvButton} onClick={() => jump(gap.firstGap!)}>Inspect gap group {gap.firstGap}</button>}
        {conflict && <button className={csvButton} onClick={() => jump(conflict.firstConflict!)}>Inspect conflict group {conflict.firstConflict}</button>}
        {!!rows.length && <button className={csvButton} disabled={blocked}
          onClick={() => saveReport(csv(rows), "retention-impact.csv")}>Save impact CSV</button>}
      </div>
      <p className="text-sm">Inspect the first match in the first affected field shown. The impact file includes column numbers instead of field names and no raw values.</p>
    </div>
  </details>;
}
