"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

// The tutorial has fixed, tiny datasets. Keep the rows readable before
// hydration and load sdvtables only when someone requests search or sort.
const ResultTable = dynamic(() => import("./ResultTable"), {
  loading: () => <p role="status">Preparing table…</p>,
});

type Props = {
  label: string;
  stack?: boolean;
  rows: Record<string, string | number | null>[];
};

export default function TutorialTable({ label, rows, stack = false }: Props) {
  const [interactive, setInteractive] = useState(false);
  const fields = Object.keys(rows[0] ?? {});
  return <div className="min-w-0 text-sm">
    <div role="region" aria-label={label} tabIndex={0} className="overflow-auto rounded-md border">
      {interactive ? <ResultTable rows={rows}/> : <table aria-label={label}
        className="w-full text-left tabular-nums [&_th]:bg-muted [&_th]:p-2 [&_td]:p-2">
        <thead className={stack ? "max-lg:sr-only" : undefined}><tr>{fields.map(field => <th key={field} scope="col">{field}</th>)}</tr></thead>
        <tbody>{rows.map((row, i) => <tr key={i} className={stack ? "border-t max-lg:grid max-lg:gap-y-1 max-lg:p-3" : "border-t"}>
          {fields.map(field => <td key={field} className={stack ? "max-lg:grid max-lg:grid-cols-[40%_1fr] max-lg:gap-2 max-lg:!p-0" : undefined}>
            {stack && <span aria-hidden="true" className="text-muted-foreground lg:hidden">{field.replaceAll("_", " ")}</span>}
            {row[field] ?? "Unavailable"}
          </td>)}
        </tr>)}</tbody>
      </table>}
    </div>
    <button type="button" onClick={() => setInteractive(!interactive)}
      className="min-h-11 font-medium text-primary underline underline-offset-4">
      {interactive ? "Show original rows" : "Search and sort"}<span className="sr-only"> · {label}</span>
    </button>
  </div>;
}
