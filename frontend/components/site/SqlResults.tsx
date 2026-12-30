import { Button } from "@components/ui/button";
import { previewLimit } from "@lib/publicSql";
import { workspaceCsv, type Row } from "@lib/workspaceQuery";
import { matchesAnswer } from "@lib/recipeAnswers";
import type { Recipe } from "@lib/sqlRecipes";
import ResultTable from "./ResultTable";
import SquareSeries from "./SquareSeries";

export default function SqlResults({ rows, file, comparison, truncated, recipe }: {
  rows: Row[]; file: string; comparison?: string; truncated: boolean; recipe?: Recipe;
}) {
  const keys = Object.keys(rows[0] ?? {});
  const metric = keys.findLast(key => rows.some(r => typeof r[key] === "number"));
  const label = keys.find(key => typeof rows[0][key] === "string");

  return <>
    <p role="status">{rows.length} rows · {file}{comparison && " + " + comparison}
      {truncated && " · More rows matched. The table and CSV include only the first " + previewLimit + ". Narrow the query to see other rows."}</p>
    {recipe && <p role="status" className="font-semibold">
      {matchesAnswer(file, recipe, rows, truncated)
        ? "All 30 rows match the recipe answer key."
        : "The result differs from the answer key. Check the release and report any discrepancy."}
    </p>}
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
