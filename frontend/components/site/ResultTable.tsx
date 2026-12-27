"use client";

import { useMemo } from "react";
import DataTable from "@components/DataTable";
import { resultTable } from "@lib/resultTable";
import type { Row } from "@lib/workspaceQuery";

export default function ResultTable({ rows, leaderboard = false }: { rows: Row[]; leaderboard?: boolean }) {
  const model = useMemo(() => resultTable(rows, leaderboard), [rows, leaderboard]);
  if (!model) return <p>No matching rows. Try another season or filter.</p>;
  return <DataTable {...model} interactive label={leaderboard ? "Player rankings" : "Query results"} />;
}
