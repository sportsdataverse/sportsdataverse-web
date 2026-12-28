"use client";

import { useMemo } from "react";
import DataTable from "@components/DataTable";
import { resultTable } from "@lib/resultTable";
import type { Row } from "@lib/workspaceQuery";
import ColumnInspection from "./ColumnInspection";

type Props = { rows: Row[]; leaderboard?: boolean; cited?: boolean; workspace?: boolean };

export default function ResultTable({ rows, leaderboard = false, cited = false, workspace = false }: Props) {
  const model = useMemo(() => resultTable(rows, leaderboard, cited, workspace), [rows, leaderboard, cited, workspace]);
  if (!model) return <p>{workspace && rows.length ? "The returned rows have no columns." : "No matching rows. Try another season or filter."}</p>;
  return <>
    {workspace && <ColumnInspection rows={rows} labels={model.labels}/>}
    <DataTable spec={model.spec} rows={model.rows} interactive label={leaderboard ? "Player rankings" : "Query results"} />
  </>;
}
