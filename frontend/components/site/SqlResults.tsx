import { Button } from "@components/ui/button";
import { previewLimit } from "@lib/publicSql";
import { workspaceCsv, type Row } from "@lib/workspaceQuery";
import ResultTable from "./ResultTable";
import SquareSeries from "./SquareSeries";

export default function SqlResults({ rows, file, comparison, truncated }: {
  rows: Row[]; file: string; comparison?: string; truncated: boolean;
}) {
  const keys = Object.keys(rows[0] ?? {});
  const metric = keys.findLast(key => rows.some(r => typeof r[key] === "number"));
  const label = keys.find(key => typeof rows[0][key] === "string");

  return <>
    <p role="status">{rows.length} rows · {file}{comparison && " + " + comparison}
      {truncated && " · More rows matched. The table and CSV include only the first " + previewLimit + ". Narrow the query to see other rows."}</p>
    {metric && <SquareSeries rows={rows} metric={metric} label={label} />}
    <ResultTable rows={rows} workspace />
    {rows.length > 0 && <Button variant="outline" onClick={() => {
      const a = document.createElement("a");
      a.download = "nba-team-stats.csv";
      a.href = URL.createObjectURL(new Blob([workspaceCsv(rows)], { type: "text/csv" }));
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }}>Download returned rows</Button>}
  </>;
}
