"use client";

import { useId } from "react";
import { SdvTable } from "@sportsdataverse/sdvtables/react";
import type { TableSpec } from "@sportsdataverse/sdvtables";

type Props<T> = {
  label: string;
  spec: TableSpec<T>;
  rows: readonly T[];
  interactive?: boolean;
  empty?: string;
};

export default function DataTable<T>({ label, spec, rows, interactive = false, empty = "No data." }: Props<T>) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  const themed: TableSpec<T> = {
    ...spec, id: "report-" + id,
    theme: { name: "sdv", density: "compact" },
  };
  return (
    <div role="region" aria-label={label} tabIndex={0}
      className="sdv-report min-w-0 max-w-full overflow-auto rounded-lg border text-sm tabular-nums">
      <SdvTable spec={themed} rows={rows} interactive={interactive} pageSize={25} />
    </div>
  );
}
