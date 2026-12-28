"use client";
import { useState } from "react";
import { evaluateMetric, saveMetric, type Definition } from "@lib/metricLab";
import type { Row } from "@lib/workspaceQuery";
import SquareSeries from "./SquareSeries";
import ResultTable from "./ResultTable";
import { Button } from "@components/ui/button";

export default function MetricLab({ rows }: { rows: Row[] }) {
  const columns = Object.keys(rows[0] ?? {});
  const [formula, edit] = useState(
    columns.find((c) => typeof rows[0][c] === "number") ?? "",
  );
  const [history, save] = useState<Definition[]>([]);
  const [selected, select] = useState(0);
  const [notice, report] = useState("");
  const current = history.find((d) => d.version === selected);
  const metric = "Metric v" + selected;
  const values = current ? evaluateMetric(rows, current.formula) : [];
  const data = values.map((value, i) => ({ Row: i + 1, [metric]: value }));
  return (
    <details className="space-y-3 rounded-lg border p-4">
      <summary className="cursor-pointer font-semibold">Custom metric</summary>
      <p className="text-sm break-words">
        Columns in this result · {columns.join(", ")}
      </p>
      <p className="text-sm">
        Use +, -, *, / and parentheses. Try weighted(made, 2, assists, 1),
        ifgt(points, 10, 1, 0), minsample(games, 5, points/games),
        rolling(points, 3), pct(points), z(points) or adjust(points, opponent).
        Adjust subtracts the group mean for any column, including position and
        conference.
      </p>
      <label className="block">
        Formula
        <input
          className="block w-full rounded border bg-background p-2 font-mono"
          maxLength={320}
          value={formula}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <Button
        onClick={() => {
          try {
            evaluateMetric(rows, formula);
            const next = saveMetric(history, formula);
            save(next);
            select(next.at(-1)!.version);
            report("");
          } catch (e) {
            report((e as Error).message);
          }
        }}
      >
        Save version
      </Button>
      <p className="text-sm">
        Last 20 versions for this result only. Rolling windows follow row order.
        Missing inputs and zero divisors produce empty values.
      </p>
      <p role="status">{notice}</p>
      {current && (
        <>
          <label>
            Version{" "}
            <select
              className="rounded border bg-background p-1"
              value={selected}
              onChange={(e) => {
                select(Number(e.target.value));
                report("");
              }}
            >
              {history.map((h) => (
                <option key={h.version} value={h.version}>
                  v{h.version}
                </option>
              ))}
            </select>
          </label>
          <code className="block break-all">{current.formula}</code>
          <Button
            variant="outline"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(current.formula);
                report("Formula copied without query data.");
              } catch {
                report("Select the formula above to copy it.");
              }
            }}
          >
            Copy formula
          </Button>
          <SquareSeries rows={data} metric={metric} />
          <ResultTable rows={data} />
        </>
      )}
    </details>
  );
}
