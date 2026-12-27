"use client";

import { defineTable } from "@sportsdataverse/sdvtables";
import DataTable from "@components/DataTable";
import type { Cohort } from "@lib/activation";

const spec = defineTable<Cohort & { rate: string }>().columns(c => [
  c.text("plan", { label: "Plan" }),
  c.int("accounts", { label: "Accounts" }),
  c.int("queries", { label: "First query" }),
  c.int("saves", { label: "First save" }),
  c.int("exports", { label: "First export" }),
  c.int("eligible", { label: "Full week" }),
  c.int("returned", { label: "Returned" }),
  c.text("rate", { label: "7-day return rate", align: "right" }),
]).build();

export default function ActivationTable({ rows }: { rows: Cohort[] }) {
  const data = rows.map(row => ({
    ...row, rate: row.eligible ? (100 * row.returned / row.eligible).toFixed(1) + "%" : "—",
  }));
  return <DataTable label="Activation and retention by plan" spec={spec} rows={data}
    empty="No workspace activity has been recorded yet." />;
}
